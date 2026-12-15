/**
 * Utilitários de segurança HTML para prevenção de XSS em contratos e templates.
 */

export function escapeHtml(value: string | null | undefined): string {
  if (!value) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);?/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n");
}

function hasDangerousUri(rawValue: string): boolean {
  const decoded = decodeBasicHtmlEntities(rawValue)
    .replace(/[\u0000-\u0020]+/g, "")
    .toLowerCase();

  return (
    decoded.startsWith("javascript:") ||
    decoded.startsWith("vbscript:") ||
    decoded.startsWith("data:text/html") ||
    decoded.startsWith("data:image/svg+xml")
  );
}

const DANGEROUS_PAIRED_TAGS =
  /<\s*(script|iframe|object|embed|svg|style|form|noscript|template|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const DANGEROUS_SINGLE_OR_UNCLOSED_TAGS =
  /<\s*\/?\s*(script|iframe|object|embed|svg|style|link|meta|base|form|input|textarea|button|select|frame|frameset|applet)\b[^>]*\/?>/gi;

const UNCLOSED_DANGEROUS_TAG =
  /<\s*(script|iframe|object|embed|svg|style)\b[\s\S]*$/gi;

/**
 * Sanitiza HTML antes de renderização com dangerouslySetInnerHTML,
 * removendo tags executáveis, manipuladores on*= e esquemas javascript:/data:text/html.
 */
export function sanitizeContractHtml(html: string | null | undefined): string {
  if (!html) return "";

  let clean = String(html);
  let previous = "";
  let iterations = 0;

  while (clean !== previous && iterations < 10) {
    previous = clean;
    iterations += 1;

    clean = clean
      .replace(DANGEROUS_PAIRED_TAGS, "")
      .replace(DANGEROUS_SINGLE_OR_UNCLOSED_TAGS, "")
      .replace(UNCLOSED_DANGEROUS_TAG, "");

    // Remove atributos de evento on*= (ex: onerror=, onload=, onclick=) e srcdoc=
    clean = clean.replace(
      /\s+(?:on[a-z0-9_-]+|srcdoc)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
      ""
    );
    // Remove atributos on*= sem valor explícito
    clean = clean.replace(/\s+on[a-z0-9_-]+(?=\s|>|\/)/gi, "");

    // Neutraliza atributos de URI perigosos (href, src, action, formaction, xlink:href, poster)
    clean = clean.replace(
      /\s+(href|src|action|formaction|xlink:href|poster)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      (full, attr: string, _raw: string, dq?: string, sq?: string, uq?: string) => {
        const val = dq ?? sq ?? uq ?? "";
        if (hasDangerousUri(val)) {
          return ` ${attr}="#blocked"`;
        }
        return full;
      }
    );

    // Neutraliza expressões CSS legadas ou url(javascript:...) em atributos style
    clean = clean.replace(
      /\s+style\s*=\s*("([^"]*)"|'([^']*)')/gi,
      (full, _raw: string, dq?: string, sq?: string) => {
        const styleVal = dq ?? sq ?? "";
        const normalizedStyle = decodeBasicHtmlEntities(styleVal)
          .replace(/[\u0000-\u0020]+/g, "")
          .toLowerCase();
        if (
          normalizedStyle.includes("javascript:") ||
          normalizedStyle.includes("vbscript:") ||
          normalizedStyle.includes("expression(") ||
          normalizedStyle.includes("-moz-binding")
        ) {
          return "";
        }
        return full;
      }
    );
  }

  return clean;
}
