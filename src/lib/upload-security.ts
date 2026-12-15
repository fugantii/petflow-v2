/**
 * Validação rigorosa no servidor para Data URLs, arquivos e URLs de anexos/imagens.
 */

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3MB

export const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const ALLOWED_UPLOAD_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export type UploadValidationResult =
  | { ok: true; value: string | null; mime?: string; byteLength?: number }
  | { ok: false; message: string; status: 400 | 413 };

function matchesMagicBytes(mime: string, buf: Buffer): boolean {
  if (mime === "image/jpeg") {
    return (
      buf.byteLength >= 3 &&
      buf[0] === 0xff &&
      buf[1] === 0xd8 &&
      buf[2] === 0xff
    );
  }
  if (mime === "image/png") {
    return (
      buf.byteLength >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === "image/webp") {
    return (
      buf.byteLength >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mime === "application/pdf") {
    return buf.byteLength >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  return false;
}

export function validateDataUrlUpload(
  rawValue: string | null | undefined,
  options?: {
    allowedMimes?: Set<string>;
    maxBytes?: number;
    allowHttps?: boolean;
    allowRelativePath?: boolean;
  }
): UploadValidationResult {
  const trimmed = rawValue?.trim() ?? "";
  if (!trimmed) {
    return { ok: true, value: null };
  }

  const allowedMimes = options?.allowedMimes ?? ALLOWED_UPLOAD_MIMES;
  const maxBytes = options?.maxBytes ?? MAX_UPLOAD_BYTES;
  const allowHttps = options?.allowHttps ?? false;
  const allowRelativePath = options?.allowRelativePath ?? false;

  if (trimmed.toLowerCase().startsWith("data:")) {
    const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      trimmed
    );
    if (!match) {
      return {
        ok: false,
        status: 400,
        message:
          "Formato de arquivo inválido. Envie apenas JPG, PNG, WEBP ou PDF em base64.",
      };
    }

    const mime = match[1].toLowerCase();
    const base64Payload = match[2].replace(/\s+/g, "");

    if (!allowedMimes.has(mime)) {
      return {
        ok: false,
        status: 400,
        message:
          "Tipo de arquivo não permitido. São aceitos apenas JPG, PNG, WEBP" +
          (allowedMimes.has("application/pdf") ? " e PDF." : "."),
      };
    }

    // Checagem rápida antes de decodificar payload gigantesco
    const estimatedBytes = Math.ceil((base64Payload.length * 3) / 4);
    if (estimatedBytes > maxBytes + 64) {
      return {
        ok: false,
        status: 413,
        message: "O arquivo enviado excede o limite máximo de 3MB.",
      };
    }

    const decoded = Buffer.from(base64Payload, "base64");
    if (decoded.byteLength === 0) {
      return {
        ok: false,
        status: 400,
        message: "Arquivo vazio ou corrompido.",
      };
    }

    if (decoded.byteLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        message: "O arquivo enviado excede o limite máximo de 3MB.",
      };
    }

    if (!matchesMagicBytes(mime, decoded)) {
      return {
        ok: false,
        status: 400,
        message:
          "O conteúdo do arquivo não corresponde ao formato declarado (JPG, PNG, WEBP ou PDF).",
      };
    }

    return {
      ok: true,
      value: `data:${mime};base64,${base64Payload}`,
      mime,
      byteLength: decoded.byteLength,
    };
  }

  if (
    allowRelativePath &&
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("..") &&
    !trimmed.includes("\\")
  ) {
    const lower = trimmed.toLowerCase();
    if (lower.endsWith(".html") || lower.endsWith(".htm") || lower.endsWith(".svg")) {
      return {
        ok: false,
        status: 400,
        message: "Tipo de arquivo local não permitido.",
      };
    }
    if (trimmed.length > 512) {
      return {
        ok: false,
        status: 400,
        message: "Caminho do arquivo muito longo.",
      };
    }
    return { ok: true, value: trimmed };
  }

  if (allowHttps && trimmed.toLowerCase().startsWith("https://")) {
    if (trimmed.length > 2048) {
      return {
        ok: false,
        status: 400,
        message: "URL informada excede o tamanho máximo permitido.",
      };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:") {
        return {
          ok: false,
          status: 400,
          message: "Informe uma URL HTTPS válida.",
        };
      }
      return { ok: true, value: parsed.toString() };
    } catch {
      return {
        ok: false,
        status: 400,
        message: "URL informada é inválida.",
      };
    }
  }

  return {
    ok: false,
    status: 400,
    message: allowHttps
      ? "Envie um arquivo permitido (JPG, PNG, WEBP ou PDF até 3MB) ou uma URL HTTPS válida."
      : "Envie apenas arquivos permitidos (JPG, PNG, WEBP ou PDF até 3MB).",
  };
}
