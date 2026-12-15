"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown } from "lucide-react";
import { setActiveBranchAction } from "@/app/actions/auth-actions";
import type { AuthBranchSummary } from "@/lib/auth-context";

interface BranchSelectorProps {
  branches: AuthBranchSummary[];
  activeBranchId: string | null;
}

export function BranchSelector({
  branches,
  activeBranchId,
}: BranchSelectorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (branches.length === 0) {
    return null;
  }

  function handleChange(nextBranchId: string) {
    startTransition(async () => {
      await setActiveBranchAction(nextBranchId);
      router.refresh();
    });
  }

  return (
    <div className="relative inline-flex items-center">
      <Building2 className="pointer-events-none absolute left-3 h-4 w-4 text-[#7C4A21]" />
      <select
        aria-label="Selecionar filial ativa"
        value={activeBranchId ?? branches[0].id}
        disabled={isPending || branches.length <= 1}
        onChange={(e) => handleChange(e.target.value)}
        className="appearance-none rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] py-2 pl-9 pr-9 text-sm font-medium text-[#3E2723] transition focus:border-[#7C4A21] focus:outline-none focus:ring-2 focus:ring-[#7C4A21]/15 disabled:cursor-default disabled:opacity-80"
      >
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
      {branches.length > 1 ? (
        <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-[#6D4C41]" />
      ) : null}
    </div>
  );
}
