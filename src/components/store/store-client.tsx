"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Edit3,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import {
  completeStoreSaleAction,
  saveStoreProductAction,
} from "@/app/actions/store-actions";
import { formatCurrencyBRL, roundCurrency } from "@/lib/pricing";

export interface StoreProductItem {
  id: string;
  name: string;
  category: string;
  price: number;
  stockQty: number;
  isActive: boolean;
}

export interface StoreTutorOption {
  id: string;
  name: string;
  dogs: { id: string; name: string }[];
}

interface StoreClientProps {
  branchName: string;
  products: StoreProductItem[];
  tutorOptions: StoreTutorOption[];
}

const PRODUCT_CATEGORIES = [
  "Petisco",
  "Ração",
  "Acessório",
  "Higiene",
  "Brinquedo",
  "Outros",
] as const;

export function StoreClient({
  branchName,
  products,
  tutorOptions,
}: StoreClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // PDV Rápido
  const [selectedTutorId, setSelectedTutorId] = useState(
    tutorOptions[0]?.id ?? ""
  );
  const [selectedDogId, setSelectedDogId] = useState("");
  const [cart, setCart] = useState<{ productId: string; quantity: number }[]>(
    []
  );
  const [discountType, setDiscountType] = useState<
    "NONE" | "FIXED" | "PERCENT"
  >("NONE");
  const [discountValue, setDiscountValue] = useState("0");
  const [paidNow, setPaidNow] = useState(true);
  const [productSearch, setProductSearch] = useState("");

  // Modal Produto
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<
    string | undefined
  >();
  const [prodName, setProdName] = useState("");
  const [prodCategory, setProdCategory] = useState<string>(
    PRODUCT_CATEGORIES[0]
  );
  const [prodPrice, setProdPrice] = useState("");
  const [prodStock, setProdStock] = useState("0");
  const [prodActive, setProdActive] = useState(true);

  const selectedTutor = useMemo(
    () => tutorOptions.find((t) => t.id === selectedTutorId) ?? null,
    [tutorOptions, selectedTutorId]
  );

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, productSearch]);

  const cartSummary = useMemo(() => {
    let subtotal = 0;
    for (const item of cart) {
      const prod = productMap.get(item.productId);
      if (prod) {
        subtotal = roundCurrency(subtotal + prod.price * item.quantity);
      }
    }
    const rawDisc = Number(discountValue) || 0;
    let discountAmount = 0;
    if (discountType === "FIXED") {
      discountAmount = Math.min(subtotal, roundCurrency(Math.max(0, rawDisc)));
    } else if (discountType === "PERCENT") {
      discountAmount = roundCurrency(
        (subtotal * Math.min(100, Math.max(0, rawDisc))) / 100
      );
    }
    const finalTotal = roundCurrency(Math.max(0, subtotal - discountAmount));
    return { subtotal, discountAmount, finalTotal };
  }, [cart, productMap, discountType, discountValue]);

  function addToCart(product: StoreProductItem) {
    if (!product.isActive || product.stockQty <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stockQty) return prev;
        return prev.map((i) =>
          i.productId === product.id
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [...prev, { productId: product.id, quantity: 1 }];
    });
  }

  function updateCartQty(productId: string, delta: number) {
    const prod = productMap.get(productId);
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.productId !== productId) return i;
          const nextQty = i.quantity + delta;
          if (nextQty <= 0) return null;
          if (prod && nextQty > prod.stockQty) return i;
          return { ...i, quantity: nextQty };
        })
        .filter((x): x is { productId: string; quantity: number } => Boolean(x))
    );
  }

  function handleCompleteSale() {
    if (!selectedTutorId || cart.length === 0) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await completeStoreSaleAction({
        tutorId: selectedTutorId,
        dogId: selectedDogId || null,
        items: cart,
        discountType,
        discountValue: Number(discountValue) || 0,
        paidNow,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setCart([]);
        setDiscountType("NONE");
        setDiscountValue("0");
        router.refresh();
      }
    });
  }

  function openNewProductModal() {
    setEditingProductId(undefined);
    setProdName("");
    setProdCategory(PRODUCT_CATEGORIES[0]);
    setProdPrice("");
    setProdStock("10");
    setProdActive(true);
    setProductModalOpen(true);
  }

  function openEditProductModal(p: StoreProductItem) {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdPrice(String(p.price));
    setProdStock(String(p.stockQty));
    setProdActive(p.isActive);
    setProductModalOpen(true);
  }

  function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveStoreProductAction({
        id: editingProductId,
        name: prodName,
        category: prodCategory,
        price: Number(prodPrice),
        stockQty: Number(prodStock),
        isActive: prodActive,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setProductModalOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
            <ShoppingBag className="h-5 w-5 text-[#7C4A21]" />
            Loja & PDV Rápido — {branchName}
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Controle de estoque e venda direta na conta do tutor (abate estoque e lança no financeiro automaticamente).
          </p>
        </div>

        <button
          type="button"
          onClick={openNewProductModal}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
        >
          <Plus className="h-4 w-4" />
          Novo Produto
        </button>
      </div>

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924]"
              : "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Catálogo de Produtos (Esquerda - 7 col) */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
              <Package className="h-4 w-4 text-[#7C4A21]" />
              Produtos & Estoque ({filteredProducts.length})
            </h3>
            <input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Buscar produto..."
              className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs text-[#3E2723]"
            />
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-8 text-center text-sm text-[#6D4C41]">
              Nenhum produto cadastrado nesta filial.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredProducts.map((p) => {
                const canAdd = p.isActive && p.stockQty > 0;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-xs ${
                      p.isActive
                        ? "border-[#E6D9C8] bg-white"
                        : "border-stone-200 bg-stone-50 opacity-75"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="rounded-full bg-[#FAF6F0] px-2 py-0.5 text-[10px] font-bold uppercase text-[#7C4A21]">
                            {p.category}
                          </span>
                          <h4 className="mt-1 text-sm font-bold text-[#3E2723]">
                            {p.name}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p)}
                          aria-label={`Editar ${p.name}`}
                          className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 text-lg font-bold text-[#7C4A21]">
                        {formatCurrencyBRL(p.price)}
                      </p>
                      <p className="text-xs text-[#6D4C41]">
                        Estoque:{" "}
                        <strong
                          className={
                            p.stockQty <= 2 ? "text-[#8E2A20]" : "text-[#3E2723]"
                          }
                        >
                          {p.stockQty} un.
                        </strong>
                        {!p.isActive ? " • Inativo" : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!canAdd}
                      onClick={() => addToCart(p)}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {canAdd ? "Adicionar à Venda" : "Indisponível"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Carrinho / PDV Rápido (Direita - 5 col) */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 space-y-4 rounded-2xl border-2 border-[#E6D9C8] bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#3E2723]">
              <ShoppingCart className="h-4 w-4 text-[#7C4A21]" />
              PDV Rápido (Caixa)
            </h3>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Tutor Comprador *
                </label>
                <select
                  value={selectedTutorId}
                  onChange={(e) => {
                    setSelectedTutorId(e.target.value);
                    setSelectedDogId("");
                  }}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                >
                  {tutorOptions.length === 0 ? (
                    <option value="">Nenhum tutor cadastrado</option>
                  ) : null}
                  {tutorOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedTutor && selectedTutor.dogs.length > 0 ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Cão (opcional)
                  </label>
                  <select
                    value={selectedDogId}
                    onChange={(e) => setSelectedDogId(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    <option value="">Sem vínculo específico</option>
                    {selectedTutor.dogs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-[#EFE6DA] pt-3">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Itens da Venda ({cart.length})
              </p>
              {cart.length === 0 ? (
                <p className="rounded-xl bg-[#FAF6F0] px-3 py-4 text-center text-xs text-[#6D4C41]">
                  Clique nos produtos ao lado para adicionar ao carrinho.
                </p>
              ) : (
                <div className="space-y-2">
                  {cart.map((item) => {
                    const prod = productMap.get(item.productId);
                    if (!prod) return null;
                    return (
                      <div
                        key={item.productId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/60 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#3E2723]">
                            {prod.name}
                          </p>
                          <p className="text-[11px] text-[#6D4C41]">
                            {formatCurrencyBRL(prod.price)} un.
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, -1)}
                            className="cursor-pointer rounded-lg border border-[#DFD2C0] bg-white p-1 hover:bg-[#FAF6F0]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center font-bold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, 1)}
                            className="cursor-pointer rounded-lg border border-[#DFD2C0] bg-white p-1 hover:bg-[#FAF6F0]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.productId, -item.quantity)
                            }
                            className="cursor-pointer rounded-lg p-1 text-[#8E2A20] hover:bg-[#FDF3F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Desconto opcional */}
            <div className="grid gap-2 border-t border-[#EFE6DA] pt-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Desconto
                </label>
                <select
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(
                      e.target.value as "NONE" | "FIXED" | "PERCENT"
                    )
                  }
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-xs text-[#3E2723]"
                >
                  <option value="NONE">Sem desconto</option>
                  <option value="FIXED">Valor fixo (R$)</option>
                  <option value="PERCENT">Percentual (%)</option>
                </select>
              </div>
              {discountType !== "NONE" ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    {discountType === "FIXED" ? "Valor (R$)" : "Porcentagem (%)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-xs text-[#3E2723]"
                  />
                </div>
              ) : null}
            </div>

            <div className="space-y-1 rounded-xl bg-[#FAF6F0] p-3 text-xs">
              <div className="flex justify-between text-[#6D4C41]">
                <span>Subtotal</span>
                <span>{formatCurrencyBRL(cartSummary.subtotal)}</span>
              </div>
              {cartSummary.discountAmount > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Desconto</span>
                  <span>- {formatCurrencyBRL(cartSummary.discountAmount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-[#DFD2C0] pt-1.5 text-sm font-bold text-[#3E2723]">
                <span>Total da Venda</span>
                <span className="text-[#7C4A21]">
                  {formatCurrencyBRL(cartSummary.finalTotal)}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPaidNow(true)}
                className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  paidNow
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-[#DFD2C0] bg-white text-[#3E2723]"
                }`}
              >
                Pago na Hora
              </button>
              <button
                type="button"
                onClick={() => setPaidNow(false)}
                className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  !paidNow
                    ? "border-amber-600 bg-amber-600 text-white"
                    : "border-[#DFD2C0] bg-white text-[#3E2723]"
                }`}
              >
                Em Aberto (Fatura)
              </button>
            </div>

            <button
              type="button"
              disabled={isPending || cart.length === 0 || !selectedTutorId}
              onClick={handleCompleteSale}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isPending ? "Finalizando..." : "Finalizar Venda"}
            </button>
          </div>
        </div>
      </div>

      {/* MODAL PRODUTO */}
      {productModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-lg font-semibold text-[#3E2723]">
                {editingProductId ? "Editar Produto" : "Novo Produto da Loja"}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Nome do Produto *
                </label>
                <input
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Ex: Bifinho Natural 100g"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Categoria *
                </label>
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Preço (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Estoque *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#3E2723]">
                <input
                  type="checkbox"
                  checked={prodActive}
                  onChange={(e) => setProdActive(e.target.checked)}
                  className="accent-[#7C4A21]"
                />
                Produto ativo para venda no PDV
              </label>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Produto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
