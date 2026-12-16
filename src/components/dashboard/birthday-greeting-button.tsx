"use client";

import { useState } from "react";
import { Check, Loader2, Send } from "lucide-react";

interface BirthdayGreetingButtonProps {
  dogId: string;
  dogName: string;
  alreadyGreeted: boolean;
}

export function BirthdayGreetingButton({
  dogId,
  dogName,
  alreadyGreeted,
}: BirthdayGreetingButtonProps) {
  const [sent, setSent] = useState(alreadyGreeted);
  const [loading, setLoading] = useState(false);

  async function handleSend() {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/dogs/${encodeURIComponent(dogId)}/birthday-greeting`,
        { method: "POST" }
      );
      if (res.ok) {
        setSent(true);
      }
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
        <Check className="h-3 w-3" />
        Parabéns enviado
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleSend}
      disabled={loading}
      title={`Enviar parabéns no Portal para o tutor de ${dogName}`}
      className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#7C4A21] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : (
        <Send className="h-3 w-3" />
      )}
      Enviar Parabéns
    </button>
  );
}
