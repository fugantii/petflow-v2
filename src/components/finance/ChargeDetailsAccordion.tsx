"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ListTree } from "lucide-react";
import type { ChargeBreakdownItem } from "@/lib/finance-breakdown";
import { formatCurrencyBRL } from "@/lib/pricing";

interface ChargeDetailsAccordionProps {
  items: ChargeBreakdownItem[];
  totalAmount: number;
  defaultOpen?: boolean;
  compact?: boolean;
}

const CATEGORY_BADGES: Record<string, { label: string; className: string }> = {
  MONTHLY: {
    label: "Creche",
    className: "bg-[#EFE6DA] text-[#5D3718]",
  },
  HOTEL: {
    label: "Hotel",
    className: "bg-amber-100 text-amber-900",
  },
  EXTRA_DAY: {
    label: "Dia Extra",
    className: "bg-sky-100 text-sky-900",
  },
  BATH: {
    label: "Banho",
    className: "bg-teal-100 text-teal-900",
  },
  STORE: {
    label: "Loja / PDV",
    className: "bg-purple-100 text-purple-900",
  },
  LATE_FEE: {
    label: "Atraso",
    className: "bg-red-100 text-red-800",
  },
  DISCOUNT: {
    label: "Desconto",
    className: "bg-emerald-100 text-emerald-900",
  },
};

export function ChargeDetailsAccordion({
  items,
  totalAmount,
  defaultOpen = false,
  compact = false,
}: ChargeDetailsAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFD2C0] bg-[#FAF6F0] font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA] ${
          compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
        }`}
      >
        <ListTree className="h-3.5 w-3.5 shrink-0" />
        <span>{open ? "Recolher detalhes" : "Detalhar despesas"}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        )}
      </button>

      {open ? (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-[#E8DDD0] bg-[#FAF6F0] text-xs text-[#3E2723]">
          <div className="divide-y divide-[#E8DDD0] px-3 py-1.5">
            {items.length === 0 ? (
              <p className="py-2 text-[#6D4C41]">
                Nenhum item detalhado disponível para esta cobrança.
              </p>
            ) : (
              items.map((item, idx) => {
                const badge = CATEGORY_BADGES[item.category] ?? {
                  label: item.category,
                  className: "bg-[#EFE6DA] text-[#5D3718]",
                };
                const isDiscount = item.amount < 0 || item.category === "DISCOUNT";

                return (
                  <div
                    key={`${item.category}-${item.dogName ?? "geral"}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {item.dogName ? (
                          <span className="font-bold text-[#3E2723]">
                            {item.dogName}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[#5D4037]">{item.label}</p>
                    </div>

                    <span
                      className={`shrink-0 font-bold ${
                        isDiscount ? "text-emerald-700" : "text-[#3E2723]"
                      }`}
                    >
                      {formatCurrencyBRL(item.amount)}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-[#E8DDD0] bg-white/80 px-3 py-2 font-bold text-[#3E2723]">
            <span>Total calculado</span>
            <span className="text-sm text-[#7C4A21]">
              {formatCurrencyBRL(totalAmount)}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
