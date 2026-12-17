import crypto from "node:crypto";
import { validateStrongPassword } from "@/lib/password-policy";

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SPECIAL = "!@#$%&*-_+=";
const ALL = `${UPPER}${LOWER}${DIGITS}${SPECIAL}`;

function pickChar(charset: string): string {
  const idx = crypto.randomBytes(1)[0] % charset.length;
  return charset[idx];
}

/**
 * Gera senha temporária criptograficamente aleatória de 12 caracteres
 * que sempre atende ao Caminho A da política de senha forte.
 */
export function generateStrongTempPassword(length = 12): string {
  const targetLen = Math.max(12, Math.min(length, 24));

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const chars = [
      pickChar(UPPER),
      pickChar(UPPER),
      pickChar(LOWER),
      pickChar(LOWER),
      pickChar(DIGITS),
      pickChar(DIGITS),
      pickChar(SPECIAL),
      pickChar(SPECIAL),
    ];

    while (chars.length < targetLen) {
      chars.push(pickChar(ALL));
    }

    // Fisher-Yates shuffle usando crypto.randomBytes
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const j = crypto.randomBytes(1)[0] % (i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }

    const candidate = chars.join("");
    if (validateStrongPassword(candidate).valid) {
      return candidate;
    }
  }

  // Fallback seguro caso raro de colisão de sequência
  return `Pf#${crypto.randomBytes(5).toString("hex")}A9!`;
}
