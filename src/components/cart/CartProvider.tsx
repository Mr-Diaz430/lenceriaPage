"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  addLine,
  cartCount,
  parseStoredCart,
  removeLine,
  serializeCart,
  setLineQuantity,
  type CartLine,
} from "@/lib/cart";

const STORAGE_KEY = "lenceria.cart.v1";

const listeners = new Set<() => void>();

function readStorage(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(STORAGE_KEY) ?? "";
}

/** `null` while rendering on the server, so the UI never claims an empty cart too early. */
function readServerSnapshot(): string | null {
  return null;
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  // Keeps two open tabs in sync.
  window.addEventListener("storage", onChange);

  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writeStorage(lines: CartLine[]): void {
  window.localStorage.setItem(STORAGE_KEY, serializeCart(lines));
  for (const listener of listeners) listener();
}

/** Always applies the change to what is stored right now, never to a stale render. */
function updateStoredCart(update: (lines: CartLine[]) => CartLine[]): void {
  writeStorage(update(parseStoredCart(readStorage())));
}

type CartContextValue = {
  lines: CartLine[];
  count: number;
  /** False during server rendering, before the stored cart is known. */
  ready: boolean;
  add: (variantId: number, quantity?: number) => void;
  setQuantity: (variantId: number, quantity: number) => void;
  remove: (variantId: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

/**
 * The cart lives in localStorage: shoppers have no account, and only variant
 * identifiers are stored. Prices and stock always come from the server.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const stored = useSyncExternalStore(subscribe, readStorage, readServerSnapshot);
  const lines = useMemo(() => parseStoredCart(stored), [stored]);

  const add = useCallback((variantId: number, quantity = 1) => {
    updateStoredCart((current) => addLine(current, variantId, quantity));
  }, []);

  const setQuantity = useCallback((variantId: number, quantity: number) => {
    updateStoredCart((current) => setLineQuantity(current, variantId, quantity));
  }, []);

  const remove = useCallback((variantId: number) => {
    updateStoredCart((current) => removeLine(current, variantId));
  }, []);

  const clear = useCallback(() => writeStorage([]), []);

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      count: cartCount(lines),
      ready: stored !== null,
      add,
      setQuantity,
      remove,
      clear,
    }),
    [lines, stored, add, setQuantity, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart() necesita estar dentro de <CartProvider>.");
  return context;
}
