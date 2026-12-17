const DISCOVERED_MODEL_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora
let discoveredModelCache: { model: string; expiresAt: number } | null = null;

export interface GeminiSourceLink {
  title: string;
  url: string;
}

export interface GeminiGenerateResult {
  ok: boolean;
  text?: string;
  sources?: GeminiSourceLink[];
  modelUsed?: string;
  status?: number;
  errorMessage?: string;
  fallbackReason?: string;
}

interface InternalCallResult extends GeminiGenerateResult {
  shouldRetryNextModel?: boolean;
}

export function getGeminiApiKey(): string | null {
  const key =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_AI_API_KEY?.trim() ||
    "";
  return key.length > 0 ? key : null;
}

export function normalizeGeminiModelName(model: string): string {
  return model.replace(/^models\//, "").trim();
}

function classifyHttpFallbackReason(status: number, message: string): string {
  const lower = message.toLowerCase();
  if (status === 401 || status === 403 || lower.includes("api key")) {
    return "HTTP_403_INVALID_KEY";
  }
  if (status === 429) return "HTTP_429_QUOTA";
  if (status === 404) return "HTTP_404_MODEL";
  if (status === 503) return "HTTP_503_UNAVAILABLE";
  if (status === 400) return "HTTP_400_BAD_REQUEST";
  return `HTTP_${status}`;
}

export async function discoverAvailableGeminiModels(
  apiKey: string
): Promise<string[]> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
    apiKey
  )}`;

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return [];
    }

    const data = (await response.json()) as {
      models?: {
        name?: string;
        supportedGenerationMethods?: string[];
      }[];
    };

    const validModels = (data.models ?? [])
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent")
      )
      .map((m) => normalizeGeminiModelName(m.name ?? ""))
      .filter((cleanName) => {
        if (!cleanName) return false;
        const lower = cleanName.toLowerCase();
        return (
          !lower.includes("tts") &&
          !lower.includes("image") &&
          !lower.includes("embedding") &&
          !lower.includes("vision")
        );
      });

    validModels.sort((a, b) => {
      const score = (name: string) => {
        const lower = name.toLowerCase();
        if (lower.includes("gemini") && lower.includes("flash")) return 2;
        if (lower.includes("gemini")) return 1;
        return 0;
      };
      return score(b) - score(a);
    });

    return Array.from(new Set(validModels));
  } catch {
    return [];
  }
}

async function callSingleGeminiModel(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  prompt: string;
  temperature: number;
  maxOutputTokens: number;
  useGoogleSearch?: boolean;
  timeoutMs: number;
}): Promise<InternalCallResult> {
  const cleanModel = normalizeGeminiModelName(params.model);
  if (!cleanModel) {
    return {
      ok: false,
      status: 404,
      errorMessage: "Empty Gemini model name",
      fallbackReason: "HTTP_404_MODEL",
      shouldRetryNextModel: true,
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const payload: Record<string, unknown> = {
    system_instruction: {
      parts: [{ text: params.systemInstruction }],
    },
    contents: [{ role: "user", parts: [{ text: params.prompt }] }],
    generationConfig: {
      temperature: params.temperature,
      maxOutputTokens: params.maxOutputTokens,
    },
  };

  if (params.useGoogleSearch) {
    payload.tools = [{ google_search: {} }];
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(params.timeoutMs),
    });

    if (!response.ok) {
      let errorMessage = response.statusText || "Unknown error";
      try {
        const errJson = (await response.json()) as {
          error?: { message?: string };
        };
        if (errJson?.error?.message) {
          errorMessage = errJson.error.message;
        }
      } catch {
        // ignore JSON parse error
      }

      const fallbackReason = classifyHttpFallbackReason(
        response.status,
        errorMessage
      );
      const shouldRetryNextModel =
        response.status === 404 ||
        response.status === 400 ||
        response.status === 503;

      return {
        ok: false,
        status: response.status,
        errorMessage,
        fallbackReason,
        shouldRetryNextModel,
      };
    }

    const data = (await response.json()) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
        groundingMetadata?: {
          groundingChunks?: {
            web?: { uri?: string; title?: string };
          }[];
        };
      }[];
    };

    const candidate = data.candidates?.[0];
    const replyText =
      candidate?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    if (!replyText) {
      return {
        ok: false,
        status: 200,
        fallbackReason: "EMPTY_RESPONSE",
        shouldRetryNextModel: true,
      };
    }

    const rawChunks = candidate?.groundingMetadata?.groundingChunks ?? [];
    const seenUrls = new Set<string>();
    const sources: GeminiSourceLink[] = [];
    for (const chunk of rawChunks) {
      const url = chunk.web?.uri?.trim();
      if (!url || !/^https?:\/\//i.test(url) || seenUrls.has(url)) continue;
      seenUrls.add(url);
      sources.push({
        title: chunk.web?.title?.trim() || new URL(url).hostname,
        url,
      });
      if (sources.length >= 6) break;
    }

    return {
      ok: true,
      text: replyText,
      sources,
      modelUsed: cleanModel,
    };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        err.message.toLowerCase().includes("timeout") ||
        err.message.toLowerCase().includes("aborted"));

    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : "Network error",
      fallbackReason: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
      shouldRetryNextModel: false,
    };
  }
}

export async function generateGeminiWithDiscovery(params: {
  systemInstruction: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  useGoogleSearch?: boolean;
  timeoutMs?: number;
}): Promise<GeminiGenerateResult> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      fallbackReason: "MISSING_API_KEY",
      errorMessage: "Chave Gemini não configurada.",
    };
  }

  const temperature = params.temperature ?? 0.5;
  const maxOutputTokens = params.maxOutputTokens ?? 900;
  const timeoutMs = params.timeoutMs ?? (params.useGoogleSearch ? 20_000 : 12_000);

  const modelCandidates = Array.from(
    new Set(
      [
        process.env.GEMINI_MODEL,
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.0-flash",
      ]
        .map((m) => (m ? normalizeGeminiModelName(m) : ""))
        .filter((m) => m.length > 0)
    )
  );

  let result: InternalCallResult = {
    ok: false,
    fallbackReason: "UNKNOWN_ERROR",
  };
  const triedModels = new Set<string>();
  let allReturned404 = modelCandidates.length > 0;

  for (const candidateModel of modelCandidates) {
    triedModels.add(candidateModel);
    result = await callSingleGeminiModel({
      apiKey,
      model: candidateModel,
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      temperature,
      maxOutputTokens,
      useGoogleSearch: params.useGoogleSearch,
      timeoutMs,
    });

    if (result.ok) {
      allReturned404 = false;
      break;
    }
    if (result.status !== 404) {
      allReturned404 = false;
    }
    if (!result.shouldRetryNextModel) {
      break;
    }
  }

  if (!result.ok && allReturned404) {
    const nowMs = Date.now();
    if (
      discoveredModelCache &&
      discoveredModelCache.expiresAt > nowMs &&
      !triedModels.has(discoveredModelCache.model)
    ) {
      const cachedModel = discoveredModelCache.model;
      triedModels.add(cachedModel);
      result = await callSingleGeminiModel({
        apiKey,
        model: cachedModel,
        systemInstruction: params.systemInstruction,
        prompt: params.prompt,
        temperature,
        maxOutputTokens,
        useGoogleSearch: params.useGoogleSearch,
        timeoutMs,
      });
      if (!result.ok && result.status === 404) {
        discoveredModelCache = null;
      }
    }

    if (!result.ok && result.status === 404) {
      const discovered = await discoverAvailableGeminiModels(apiKey);
      const firstDiscovered = discovered.find((m) => !triedModels.has(m));
      if (firstDiscovered) {
        discoveredModelCache = {
          model: firstDiscovered,
          expiresAt: Date.now() + DISCOVERED_MODEL_CACHE_TTL_MS,
        };
        result = await callSingleGeminiModel({
          apiKey,
          model: firstDiscovered,
          systemInstruction: params.systemInstruction,
          prompt: params.prompt,
          temperature,
          maxOutputTokens,
          useGoogleSearch: params.useGoogleSearch,
          timeoutMs,
        });
      }
    }
  }

  return result;
}
