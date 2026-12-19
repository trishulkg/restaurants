import type { Locale } from './api.ts';
import type { LocalizedText } from './menu.ts';

export const ORDER_STATUSES = ['awaiting_payment', 'placed', 'accepted', 'preparing', 'ready', 'completed', 'rejected', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Every allowed step. awaiting_payment becomes placed only through a confirmed payment. */
export const NEXT_STATUSES: Record<OrderStatus, readonly OrderStatus[]> = {
  awaiting_payment: ['placed', 'cancelled'],
  placed: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  rejected: [],
  cancelled: [],
};
export const canMove = (from: OrderStatus, to: OrderStatus) => NEXT_STATUSES[from].includes(to);
/** What staff are working on now. */
export const ACTIVE_STATUSES = ['placed', 'accepted', 'preparing', 'ready'] as const satisfies readonly OrderStatus[];
export const isFinished = (status: OrderStatus) => NEXT_STATUSES[status].length === 0;

export const ORDER_TYPES = ['pickup', 'dine_in'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];
export const PAYMENT_CHOICES = ['counter', 'online'] as const;
export type PaymentChoice = (typeof PAYMENT_CHOICES)[number];
export const PAYMENT_METHODS = ['cash', 'card', 'online'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type PaymentState = 'unpaid' | 'paid' | 'partly_refunded' | 'refunded';
export function paymentState(order: { paidCents: number; refundedCents: number }): PaymentState {
  if (order.paidCents === 0) return 'unpaid';
  if (order.refundedCents === 0) return 'paid';
  return order.refundedCents >= order.paidCents ? 'refunded' : 'partly_refunded';
}

export interface OrderLine {
  id: string;
  itemId: string;
  name: LocalizedText;
  options: { id: string; name: LocalizedText; priceCents: number }[];
  quantity: number;
  /** One piece with options, without deposit. */
  unitPriceCents: number;
  depositCents: number;
  vatRate: number;
  note: string;
}
export const lineTotal = (line: Pick<OrderLine, 'unitPriceCents' | 'depositCents' | 'quantity'>) =>
  (line.unitPriceCents + line.depositCents) * line.quantity;

export interface VatPart { rate: number; grossCents: number; vatCents: number }
/** VAT contained in the gross prices, per rate. */
export function vatParts(lines: readonly Pick<OrderLine, 'unitPriceCents' | 'depositCents' | 'quantity' | 'vatRate'>[]): VatPart[] {
  const gross = new Map<number, number>();
  for (const line of lines) gross.set(line.vatRate, (gross.get(line.vatRate) ?? 0) + lineTotal(line));
  return [...gross].sort(([a], [b]) => b - a).map(([rate, grossCents]) => ({ rate, grossCents, vatCents: Math.round((grossCents * rate) / (100 + rate)) }));
}

export interface Order {
  id: string;
  number: number;
  status: OrderStatus;
  type: OrderType;
  tableName: string | null;
  guestName: string;
  note: string;
  paymentChoice: PaymentChoice;
  totalCents: number;
  paidCents: number;
  refundedCents: number;
  /** Why staff rejected or cancelled it. */
  reason: string | null;
  readyAt: string | null;
  createdAt: string;
  lines: OrderLine[];
  events: { status: OrderStatus; at: string }[];
}

export interface StaffOrder extends Order {
  phone: string | null;
  source: 'guest' | 'staff';
  payments: { id: string; method: PaymentMethod; amountCents: number; at: string }[];
  refunds: { id: string; amountCents: number; reason: string; at: string }[];
}

export const MESSAGE_EVENTS = ['accepted', 'ready', 'rejected', 'cancelled', 'refunded'] as const;
export type MessageEvent = (typeof MESSAGE_EVENTS)[number];
export const MESSAGE_FIELDS = ['name', 'number', 'restaurant', 'time', 'reason', 'amount'] as const;

export interface MessageTemplate { event: MessageEvent; locale: Locale; body: string; custom: boolean }
export interface SentMessage { id: string; event: MessageEvent; orderNumber: number; phone: string; body: string; status: 'simulated' | 'sent' | 'failed'; at: string }

export interface Table { id: string; name: string; code: string }
export interface CustomerSummary { id: string; phone: string; name: string | null; orders: number; spentCents: number; lastOrderAt: string | null }
export interface StaffAccount { id: string; name: string; email: string; role: import('./api.ts').StaffRole; active: boolean }
export interface AuditEntry { id: string; action: string; staffName: string | null; details: Record<string, unknown>; at: string }

export interface Report {
  orders: number;
  grossCents: number;
  refundedCents: number;
  byMethod: { method: PaymentMethod; paidCents: number; refundedCents: number }[];
  byDay: { day: string; grossCents: number; orders: number }[];
  vat: VatPart[];
  topItems: { name: LocalizedText; quantity: number; grossCents: number }[];
}
