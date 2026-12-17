"use client";

import { useMemo, useState } from "react";
import { Check, Eye, EyeOff, X } from "lucide-react";
import {
  validateStrongPassword,
  type PasswordValidationContext,
} from "@/lib/password-policy";

interface PasswordStrengthFieldProps {
  id?: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  context?: PasswordValidationContext;
  showChecklist?: boolean;
  className?: string;
}

export function PasswordStrengthField({
  id = "password",
  name = "password",
  label = "Nova senha",
  value,
  onChange,
  placeholder = "Mínimo 8 caracteres ou frase-senha 14+",
  autoComplete = "new-password",
  required = true,
  disabled = false,
  context,
  showChecklist = true,
  className = "",
}: PasswordStrengthFieldProps) {
  const [visible, setVisible] = useState(false);

  const validation = useMemo(
    () => validateStrongPassword(value, context),
    [value, context]
  );

  const barColor =
    validation.score >= 4
      ? "bg-emerald-600"
      : validation.score === 3
        ? "bg-[#7C4A21]"
        : validation.score === 2
          ? "bg-amber-500"
          : "bg-red-500";

  const labelColor =
    validation.score >= 4
      ? "text-emerald-700"
      : validation.score === 3
        ? "text-[#7C4A21]"
        : validation.score === 2
          ? "text-amber-700"
          : "text-red-700";

  return (
    <div className={className}>
      {label ? (
        <label
          htmlFor={id}
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D4C41]"
        >
          {label}
        </label>
      ) : null}

      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 pr-11 text-sm text-[#3E2723] outline-none transition focus:border-[#7C4A21] focus:bg-white disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          tabIndex={-1}
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-[#6D4C41] transition hover:bg-[#EFE6DA] hover:text-[#3E2723]"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </button>
      </div>

      {value.length > 0 ? (
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`h-1.5 rounded-full transition-colors ${
                    validation.score >= step ? barColor : "bg-[#E8DDD0]"
                  }`}
                />
              ))}
            </div>
            <span className={`text-xs font-semibold ${labelColor}`}>
              {validation.label}
            </span>
          </div>

          {showChecklist ? (
            <ul className="space-y-1 rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/80 p-2.5 text-xs">
              {validation.checks.map((check) => (
                <li
                  key={check.id}
                  className={`flex items-center gap-1.5 ${
                    check.passed ? "text-emerald-800" : "text-[#6D4C41]"
                  }`}
                >
                  {check.passed ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <X className="h-3.5 w-3.5 shrink-0 text-[#9E8B7A]" />
                  )}
                  <span>{check.label}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {!validation.valid && validation.errors.length > 0 ? (
            <p className="text-xs text-red-700">{validation.errors[0]}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
