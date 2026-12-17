import crypto from "node:crypto";
import { normalizeCpf, normalizeDocumentDigits } from "@/lib/cpf-format";

/**
 * Criptografia AES-256-GCM e HMAC-SHA256 para proteção de CPF (LGPD).
 *
 * RECOMENDAÇÃO DE PRODUÇÃO (Vercel):
 * Configure uma variável de ambiente dedicada `CPF_ENCRYPTION_KEY` (32+ caracteres aleatórios)
 * para separar a chave de criptografia de dados pessoais da chave de sessão (`AUTH_SECRET`).
 */

function getDerivedKey(): Buffer {
  const rawSecret =
    process.env.CPF_ENCRYPTION_KEY?.trim() || process.env.AUTH_SECRET?.trim();

  if (!rawSecret) {
    throw new Error(
      "Chave de criptografia ausente: configure CPF_ENCRYPTION_KEY ou AUTH_SECRET no ambiente."
    );
  }

  return crypto.createHash("sha256").update(rawSecret, "utf8").digest();
}

export function encryptCpf(rawDigits: string): string {
  const digits = normalizeCpf(rawDigits);
  if (digits.length !== 11) {
    throw new Error("CPF inválido para criptografia.");
  }

  const key = getDerivedKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(digits, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptCpf(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Formato de payload de CPF criptografado inválido.");
  }

  const [, ivB64, tagB64, dataB64] = parts;
  const key = getDerivedKey();
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const encrypted = Buffer.from(dataB64, "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

export function hashCpf(rawDigits: string, tenantId: string): string {
  const digits = normalizeCpf(rawDigits);
  if (digits.length !== 11) {
    throw new Error("CPF inválido para geração de hash.");
  }

  const key = getDerivedKey();
  return crypto
    .createHmac("sha256", key)
    .update(`${tenantId}:${digits}`, "utf8")
    .digest("hex");
}

export function encryptSensitiveDocument(raw: string): string {
  const digits = normalizeDocumentDigits(raw);
  if (digits.length !== 11 && digits.length !== 14) {
    throw new Error("Documento inválido para criptografia.");
  }

  const key = getDerivedKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(digits, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}
