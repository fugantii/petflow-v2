export interface PasswordValidationContext {
  email?: string | null;
  name?: string | null;
}

export interface PasswordCheckItem {
  id: string;
  label: string;
  passed: boolean;
}

export type PasswordStrengthLabel = "Fraca" | "Regular" | "Boa" | "Forte";

export interface PasswordValidationResult {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  label: PasswordStrengthLabel;
  checks: PasswordCheckItem[];
  errors: string[];
}

const COMMON_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "87654321",
  "00000000",
  "11111111",
  "password",
  "password1",
  "password123",
  "qwertyui",
  "qwerty123",
  "abcdefgh",
  "senha123",
  "senha@123",
  "senha1234",
  "mudar123",
  "mudar@123",
  "admin123",
  "admin@123",
  "petflow123",
  "petflow@123",
  "happydog123",
  "happydog@123",
  "creche123",
  "teste123",
  "teste@123",
]);

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isSimpleSequenceOrRepeated(password: string): boolean {
  const lower = password.toLowerCase();
  if (lower.length >= 6 && /^(.)\1+$/.test(lower)) {
    return true;
  }

  const sequences = [
    "01234567890123456789",
    "98765432109876543210",
    "abcdefghijklmnopqrstuvwxyz",
    "zyxwvutsrqponmlkjihgfedcba",
    "qwertyuiopasdfghjklzxcvbnm",
  ];

  if (lower.length >= 8) {
    for (const seq of sequences) {
      if (seq.includes(lower)) {
        return true;
      }
    }
  }

  return false;
}

export function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function validateStrongPassword(
  password: string,
  context?: PasswordValidationContext
): PasswordValidationResult {
  const errors: string[] = [];
  const raw = password ?? "";
  const byteLength = getUtf8ByteLength(raw);

  const hasMin8 = raw.length >= 8;
  const hasMin14 = raw.length >= 14;
  const max72Bytes = byteLength <= 72;
  const hasUpper = /[A-Z]/.test(raw);
  const hasLower = /[a-z]/.test(raw);
  const hasDigit = /\d/.test(raw);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(raw);
  const hasSpace = /\s/.test(raw);

  const normalizedPwd = normalizeText(raw);
  const isCommon =
    COMMON_PASSWORDS.has(normalizedPwd) || isSimpleSequenceOrRepeated(raw);

  let containsPersonalInfo = false;
  if (context?.email) {
    const localPart = normalizeText(context.email.split("@")[0] ?? "");
    if (localPart.length >= 4 && normalizedPwd.includes(localPart)) {
      containsPersonalInfo = true;
    }
  }
  if (context?.name) {
    const firstName = normalizeText(context.name.split(/\s+/)[0] ?? "");
    if (firstName.length >= 4 && normalizedPwd.includes(firstName)) {
      containsPersonalInfo = true;
    }
  }

  const pathAPassed =
    hasMin8 && hasUpper && hasLower && hasDigit && hasSpecial;

  const charTypesCount = [
    hasUpper,
    hasLower,
    hasDigit,
    hasSpecial || hasSpace,
  ].filter(Boolean).length;
  const pathBPassed = hasMin14 && charTypesCount >= 2;

  if (!raw) {
    errors.push("Informe uma senha.");
  } else {
    if (!max72Bytes) {
      errors.push("A senha deve ter no máximo 72 bytes UTF-8.");
    }
    if (isCommon) {
      errors.push(
        "Essa senha é muito comum ou previsível. Escolha uma combinação única."
      );
    }
    if (containsPersonalInfo) {
      errors.push(
        "A senha não pode conter seu nome ou a parte principal do seu e-mail."
      );
    }
    if (!pathAPassed && !pathBPassed) {
      if (!hasMin8) {
        errors.push(
          "A senha deve ter pelo menos 8 caracteres (ou 14+ caracteres em frase-senha)."
        );
      } else {
        errors.push(
          "Use pelo menos 1 maiúscula, 1 minúscula, 1 número e 1 símbolo (ou uma frase-senha com 14+ caracteres)."
        );
      }
    }
  }

  const checks: PasswordCheckItem[] = [
    {
      id: "length",
      label: "Mínimo de 8 caracteres (ou 14+ em frase-senha)",
      passed: hasMin8,
    },
    {
      id: "upper_lower",
      label: "Letras maiúsculas e minúsculas",
      passed: (hasUpper && hasLower) || pathBPassed,
    },
    {
      id: "digit_special",
      label: "Pelo menos 1 número e 1 símbolo (!@#$...)",
      passed: (hasDigit && hasSpecial) || pathBPassed,
    },
    {
      id: "not_common",
      label: "Sem sequências óbvias ou dados pessoais",
      passed: raw.length > 0 && !isCommon && !containsPersonalInfo && max72Bytes,
    },
  ];

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (raw.length > 0) {
    const passedCount = checks.filter((c) => c.passed).length;
    if (!max72Bytes || isCommon || containsPersonalInfo) {
      score = 1;
    } else if (pathAPassed || pathBPassed) {
      score = raw.length >= 12 || pathBPassed ? 4 : 3;
    } else if (passedCount >= 2) {
      score = 2;
    } else {
      score = 1;
    }
  }

  const labelMap: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthLabel> = {
    0: "Fraca",
    1: "Fraca",
    2: "Regular",
    3: "Boa",
    4: "Forte",
  };

  return {
    valid: errors.length === 0,
    score,
    label: labelMap[score],
    checks,
    errors,
  };
}
