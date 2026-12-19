import { useQuery } from '@tanstack/react-query';
import { chosenOptions, unitPrice, type MenuItem, type MenuOption } from '@trishul/shared';
import type { Picked } from '@trishul/ui';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { menuQuery } from './queries.ts';

interface CartLine extends Picked { id: string; itemId: string }
export interface SeatedAt { code: string; name: string }
/** A cart line with today's menu. `item` is null once it can no longer be ordered like this. */
export interface PricedLine extends CartLine { item: MenuItem | null; options: MenuOption[]; totalCents: number }

function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return initial; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* the cart lasts until the page closes */ }
  }, [key, value]);
  return [value, setValue] as const;
}

const sameChoice = (a: Picked & { itemId: string }, b: Picked & { itemId: string }) =>
  a.itemId === b.itemId && a.note === b.note && [...a.optionIds].sort().join() === [...b.optionIds].sort().join();

function useCartState() {
  const [lines, setLines] = useStored<CartLine[]>('cart', []);
  // One key per cart: sending the same order twice cannot create two.
  const [key, setKey] = useStored('cart-key', crypto.randomUUID());
  const [seat, setSeat] = useStored<(SeatedAt & { until: number }) | null>('table', null);
  const menu = useQuery(menuQuery);
  const items = new Map(menu.data?.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  const priced = lines.map((line): PricedLine => {
    const item = items.get(line.itemId);
    const options = item?.available ? chosenOptions(item, line.optionIds) : null;
    if (!item || !options) return { ...line, item: null, options: [], totalCents: 0 };
    return { ...line, item, options, totalCents: (unitPrice(item, options) + item.depositCents) * line.quantity };
  });
  return {
    lines: priced, key, loaded: !!menu.data,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    totalCents: priced.reduce((n, l) => n + l.totalCents, 0),
    countOf: (itemId: string) => lines.reduce((n, l) => n + (l.itemId === itemId ? l.quantity : 0), 0),
    add: (itemId: string, picked: Picked) => setLines((all) => {
      const same = all.find((l) => sameChoice(l, { ...picked, itemId }));
      return same ? all.map((l) => l === same ? { ...l, quantity: Math.min(50, l.quantity + picked.quantity) } : l) : [...all, { ...picked, itemId, id: crypto.randomUUID() }];
    }),
    setQuantity: (id: string, quantity: number) => setLines((all) => quantity > 0 ? all.map((l) => l.id === id ? { ...l, quantity } : l) : all.filter((l) => l.id !== id)),
    clear: () => { setLines([]); setKey(crypto.randomUUID()); },
    renewKey: () => setKey(crypto.randomUUID()),
    // A scanned table is forgotten after a meal's time, so tomorrow's pickup order is not sent to it.
    seat: seat && seat.until > Date.now() ? seat : null,
    sitAt: (table: SeatedAt | null) => setSeat(table && { ...table, until: Date.now() + 4 * 3_600_000 }),
  };
}

const CartContext = createContext<ReturnType<typeof useCartState> | null>(null);
export const CartProvider = ({ children }: { children: ReactNode }) => <CartContext value={useCartState()}>{children}</CartContext>;
export function useCart() {
  const cart = use(CartContext);
  if (!cart) throw new Error('useCart needs a CartProvider');
  return cart;
}
