/**
 * Gerador de payload EMV / BR Code Pix (padrão Banco Central do Brasil)
 * com cálculo de CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF).
 */

export interface PixPayloadInput {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  txid?: string;
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function sanitizePixText(value: string, maxLength: number, fallback: string): string {
  const cleaned = stripAccents(value)
    .replace(/[^A-Za-z0-9 .\-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  const result = cleaned.slice(0, maxLength).trim();
  return result || fallback;
}

export function normalizePixKey(pixKey: string, pixKeyType?: string | null): string {
  const trimmed = pixKey.trim();
  if (!trimmed) return "";
  if (pixKeyType === "CPF" || pixKeyType === "CNPJ") {
    return trimmed.replace(/\D/g, "");
  }
  if (pixKeyType === "PHONE") {
    const digits = trimmed.replace(/\D/g, "");
    if (trimmed.startsWith("+")) return `+${digits}`;
    return digits.startsWith("55") ? `+${digits}` : `+55${digits}`;
  }
  return trimmed;
}

function sanitizeTxid(txid?: string): string {
  const cleaned = stripAccents(txid ?? "PETFLOW")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 25);
  return cleaned || "PETFLOW";
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function generatePixBrCode(input: PixPayloadInput): string {
  const key = input.pixKey.trim();
  const merchantName = sanitizePixText(input.merchantName, 25, "PETFLOW");
  const merchantCity = sanitizePixText(input.merchantCity, 15, "SAO PAULO");
  const txid = sanitizeTxid(input.txid);

  const merchantAccountInfo = tlv(
    "26",
    tlv("00", "br.gov.bcb.pix") + tlv("01", key)
  );

  const formattedAmount =
    Number.isFinite(input.amount) && input.amount > 0
      ? input.amount.toFixed(2)
      : null;

  const additionalDataField = tlv("62", tlv("05", txid));

  const payloadWithoutCrc = [
    tlv("00", "01"),
    merchantAccountInfo,
    tlv("52", "0000"),
    tlv("53", "986"),
    ...(formattedAmount ? [tlv("54", formattedAmount)] : []),
    tlv("58", "BR"),
    tlv("59", merchantName),
    tlv("60", merchantCity),
    additionalDataField,
    "6304",
  ].join("");

  const crc = computeCrc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}
