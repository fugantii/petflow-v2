"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { getSaoPauloCurrentMonthString, roundCurrency } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export interface StoreActionResult {
  ok: boolean;
  message: string;
}

const saveProductSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Informe o nome do produto."),
  category: z.string().trim().min(2, "Informe a categoria."),
  price: z.coerce.number().min(0.01, "Preço deve ser maior que zero."),
  stockQty: z.coerce
    .number()
    .int()
    .min(0, "Estoque não pode ser negativo."),
  isActive: z.boolean().default(true),
});

export async function saveStoreProductAction(
  payload: z.input<typeof saveProductSchema>
): Promise<StoreActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para gerenciar produtos." };
  }

  const parsed = saveProductSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  if (!data.id) {
    await prisma.storeProduct.create({
      data: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        name: data.name,
        category: data.category,
        price: roundCurrency(data.price),
        stockQty: data.stockQty,
        isActive: data.isActive,
      },
    });
    revalidatePath("/dashboard/loja");
    return { ok: true, message: "Produto cadastrado na loja!" };
  }

  const existing = await prisma.storeProduct.findFirst({
    where: {
      id: data.id,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Produto não encontrado nesta filial." };
  }

  await prisma.storeProduct.update({
    where: { id: existing.id },
    data: {
      name: data.name,
      category: data.category,
      price: roundCurrency(data.price),
      stockQty: data.stockQty,
      isActive: data.isActive,
    },
  });

  revalidatePath("/dashboard/loja");
  return { ok: true, message: "Produto atualizado com sucesso." };
}

const completeSaleSchema = z.object({
  tutorId: z.string().min(1, "Selecione o tutor comprador."),
  dogId: z.string().optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().min(1),
      })
    )
    .min(1, "Adicione pelo menos um produto ao carrinho."),
  discountType: z.enum(["NONE", "FIXED", "PERCENT"]).default("NONE"),
  discountValue: z.coerce.number().min(0).default(0),
  paidNow: z.boolean().default(false),
});

export async function completeStoreSaleAction(
  payload: z.input<typeof completeSaleSchema>
): Promise<StoreActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para registrar vendas." };
  }

  const parsed = completeSaleSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const { tutorId, dogId, items, discountType, discountValue, paidNow } =
    parsed.data;
  const { tenantId, branchId } = ctx;

  const tutor = await prisma.tutor.findFirst({
    where: { id: tutorId, tenantId },
    select: { id: true, name: true },
  });
  if (!tutor) {
    return { ok: false, message: "Tutor não encontrado nesta creche." };
  }

  if (dogId) {
    const dog = await prisma.dog.findFirst({
      where: { id: dogId, tenantId, branchId },
      select: { id: true },
    });
    if (!dog) {
      return { ok: false, message: "Cão não encontrado nesta filial." };
    }
  }

  // Agrupa quantidades caso o mesmo produto apareça mais de uma vez
  const qtyByProductId = new Map<string, number>();
  for (const item of items) {
    qtyByProductId.set(
      item.productId,
      (qtyByProductId.get(item.productId) ?? 0) + item.quantity
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const productIds = Array.from(qtyByProductId.keys());
      const products = await tx.storeProduct.findMany({
        where: {
          id: { in: productIds },
          tenantId,
          branchId,
          isActive: true,
        },
      });

      const productMap = new Map(products.map((p) => [p.id, p]));
      let subtotal = 0;
      const itemLabels: string[] = [];

      for (const [productId, qty] of qtyByProductId.entries()) {
        const prod = productMap.get(productId);
        if (!prod) {
          throw new Error("Um dos produtos selecionados não está ativo.");
        }
        const decremented = await tx.storeProduct.updateMany({
          where: {
            id: prod.id,
            tenantId,
            branchId,
            stockQty: { gte: qty },
          },
          data: {
            stockQty: { decrement: qty },
          },
        });
        if (decremented.count === 0) {
          throw new Error(
            `Estoque insuficiente para "${prod.name}". Disponível: ${prod.stockQty}.`
          );
        }

        const unitPrice = Number(prod.price);
        subtotal = roundCurrency(subtotal + unitPrice * qty);
        itemLabels.push(`${qty}x ${prod.name}`);
      }

      let discountAmount = 0;
      if (discountType === "FIXED") {
        discountAmount = Math.min(subtotal, roundCurrency(discountValue));
      } else if (discountType === "PERCENT") {
        const pct = Math.min(100, Math.max(0, discountValue));
        discountAmount = roundCurrency((subtotal * pct) / 100);
      }

      const finalTotal = roundCurrency(Math.max(0, subtotal - discountAmount));
      const now = new Date();
      const referenceMonth = getSaoPauloCurrentMonthString(now);

      const discountNote =
        discountAmount > 0
          ? ` (desc. R$ ${discountAmount.toFixed(2).replace(".", ",")})`
          : "";

      await tx.ledgerEntry.create({
        data: {
          tenantId,
          branchId,
          tutorId: tutor.id,
          dogId: dogId || null,
          category: "STORE",
          description: `Loja: ${itemLabels.join(", ")}${discountNote}`,
          amount: finalTotal,
          referenceMonth,
          status: paidNow ? "PAID" : "OPEN",
          paidAt: paidNow ? now : null,
        },
      });

      return { finalTotal };
    });

    revalidatePath("/dashboard/loja");
    revalidatePath("/dashboard/financeiro");
    revalidatePath("/dashboard");
    revalidatePath("/tutor");

    return {
      ok: true,
      message: `Venda finalizada para ${tutor.name} (R$ ${result.finalTotal.toFixed(2).replace(".", ",")}) — ${paidNow ? "Pago na hora" : "Lançado em aberto"}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Não foi possível finalizar a venda.",
    };
  }
}
