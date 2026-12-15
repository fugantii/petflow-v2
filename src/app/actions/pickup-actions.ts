"use server";

import { revalidatePath } from "next/cache";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export async function dismissPickupNoticeAction(pickupNoticeId: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR") {
    return { ok: false, message: "Sem permissão para dispensar aviso." };
  }

  const updated = await prisma.pickupNotice.updateMany({
    where: {
      id: pickupNoticeId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      dismissedAt: null,
    },
    data: {
      dismissedAt: new Date(),
    },
  });

  if (updated.count === 0) {
    return { ok: false, message: "Aviso não encontrado ou já dispensado." };
  }

  revalidatePath("/dashboard/tv");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/tutor");

  return { ok: true, message: "Aviso de portaria dispensado." };
}
