const HONORIFIC_PREFIXES = new Set([
  "dr.",
  "dra.",
  "dr",
  "dra",
  "sr.",
  "sra.",
  "sr",
  "sra",
  "prof.",
  "profa.",
  "prof",
  "profa",
]);

/**
 * Formata o nome do usuário para exibição em saudações.
 * Preserva pronomes de tratamento (ex.: "Dra. Camila", "Dr. João")
 * e nunca inclui emoji de mãozinha.
 */
export function formatDisplayGreetingName(
  fullName: string | null | undefined
): string {
  if (!fullName) return "Usuário";

  const sanitized = fullName.replace(/👋/g, "").trim();
  if (!sanitized) return "Usuário";

  const parts = sanitized.split(/\s+/);
  if (parts.length >= 2 && HONORIFIC_PREFIXES.has(parts[0].toLowerCase())) {
    return `${parts[0]} ${parts[1]}`;
  }

  return parts[0];
}
