"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  price: number;
  qty: number;
  maxQty: number;
  remaining?: number;
  image?: string | null;
}

interface CartContextValue {
  items: CartItem[];
  add: (item: Omit<CartItem, "qty">, qty: number) => void;
  update: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  replace: (items: CartItem[]) => void;
  count: number;
  ready: boolean;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "tart_shop_cart_v1";

function mergeCart(local: CartItem[], account: CartItem[]): CartItem[] {
  const merged = new Map(account.map((item) => [item.productId, { ...item }]));
  for (const item of local) {
    const saved = merged.get(item.productId);
    if (saved) {
      saved.qty = Math.min(saved.maxQty, saved.qty + item.qty);
    } else {
      merged.set(item.productId, { ...item });
    }
  }
  return [...merged.values()];
}

function readLocalCart(): CartItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item: CartItem) =>
      item && typeof item.productId === "string" && typeof item.name === "string" &&
      Number.isInteger(item.qty) && item.qty > 0 && Number.isFinite(item.price)
    );
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [accountCartReady, setAccountCartReady] = useState(false);
  const accountId = useRef<string | null>(null);
  const hydrationComplete = useRef(false);
  const replacePending = useRef(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastSequence = useRef(0);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const local = readLocalCart();
      if (active) setItems(local);
      try {
        const response = await fetch("/api/cart", { cache: "no-store" });
        const result = await response.json();
        if (active && response.ok && result.ok) {
          accountId.current = result.accountId;
          setItems(mergeCart(local, result.items ?? []));
          setAccountCartReady(true);
        } else if (active && response.status === 401) {
          accountId.current = null;
          setAccountCartReady(false);
        }
      } catch {
        /* سبد محلی بدون اتصال شبکه هم در دسترس می‌ماند */
      } finally {
        if (active) {
          hydrationComplete.current = true;
          setReady(true);
        }
      }
    }
    void hydrate();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready || !hydrationComplete.current) return;
    let active = true;
    async function refreshAccountCart() {
      try {
        const response = await fetch("/api/cart", { cache: "no-store" });
        if (response.status === 401) {
          accountId.current = null;
          setAccountCartReady(false);
          return;
        }
        const result = await response.json();
        if (!active || !response.ok || !result.ok) return;
        if (accountId.current !== result.accountId) {
          accountId.current = result.accountId;
          if (!replacePending.current) setItems((current) => mergeCart(current, result.items ?? []));
        }
        replacePending.current = false;
        setAccountCartReady(true);
      } catch {
        /* سبد محلی بدون اتصال شبکه هم در دسترس می‌ماند */
      }
    }
    void refreshAccountCart();
    return () => { active = false; };
  }, [pathname, ready]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* حالت خصوصی مرورگر */
    }
  }, [items, ready]);

  useEffect(() => {
    if (!ready || !accountCartReady) return;
    const timer = window.setTimeout(() => {
      void fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: items.map((item) => ({ productId: item.productId, qty: item.qty })) })
      }).catch(() => null);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [items, ready, accountCartReady]);

  const showToast = (text: string) => {
    toastSequence.current += 1;
    setToast({ id: toastSequence.current, text });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  const add = (item: Omit<CartItem, "qty">, qty: number) => {
    setItems((previous) => {
      const existing = previous.find((entry) => entry.productId === item.productId);
      if (existing) {
        return previous.map((entry) => entry.productId === item.productId
          ? { ...entry, ...item, qty: Math.min(entry.qty + qty, item.maxQty) }
          : entry);
      }
      return [...previous, { ...item, qty: Math.min(qty, item.maxQty) }];
    });
    showToast("به سبد اضافه شد");
  };

  const update = (productId: string, qty: number) => {
    setItems((previous) => previous
      .map((entry) => entry.productId === productId
        ? { ...entry, qty: Math.max(0, Math.min(qty, entry.maxQty)) }
        : entry)
      .filter((entry) => entry.qty > 0));
  };

  const remove = (productId: string) => setItems((previous) => previous.filter((entry) => entry.productId !== productId));
  /* پاک‌کردن سبد بی‌درنگ در حافظهٔ مرورگر هم نوشته می‌شود تا بعد از ثبت سفارش و رفتن به صفحهٔ بعد، سبد قدیمی برنگردد */
  const clear = () => {
    setItems([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* حالت خصوصی مرورگر */
    }
  };
  const replace = (nextItems: CartItem[]) => {
    replacePending.current = true;
    setItems(nextItems);
  };
  const count = items.reduce((sum, entry) => sum + entry.qty, 0);

  return (
    <CartContext.Provider value={{ items, add, update, remove, clear, replace, count, ready }}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {toast?.text ?? ""}
      </div>
      {toast && (
        <div key={toast.id} className="tart-toast" aria-hidden="true">
          <span className="tart-toast-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
              <path d="m5 12 4.5 4.5L19 7" />
            </svg>
          </span>
          <span>{toast.text}</span>
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart باید داخل CartProvider استفاده شود");
  return context;
}
