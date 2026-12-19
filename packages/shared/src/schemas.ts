import { z } from 'zod';
import { LOCALES, STAFF_ROLES } from './api.ts';
import { ADDITIVES, ALLERGENS, TAGS, VAT_RATES } from './menu.ts';
import { MESSAGE_EVENTS, ORDER_STATUSES, ORDER_TYPES, PAYMENT_CHOICES } from './order.ts';

export const otpRequestBody = z.object({
  phone: z.string().trim().min(4).max(32),
});

export const otpVerifyBody = z.object({
  phone: z.string().trim().min(4).max(32),
  code: z.string().trim().regex(/^\d{6}$/),
  locale: z.enum(LOCALES),
});

export const staffLoginBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(200),
});

const cents = z.int().min(0).max(1_000_000);
const text = (max: number) => z.string().trim().max(max);
const localized = (max: number) => z.object({ de: text(max).min(1), en: text(max).default('') });
const maybeLocalized = (max: number) => z.object({ de: text(max).default(''), en: text(max).default('') });
const uniqueIds = (list: { id: string }[]) => new Set(list.map((x) => x.id)).size === list.length;

export const idParams = z.object({ id: z.uuid() });
export const codeParams = z.object({ code: z.string().min(1).max(64) });

export const categoryBody = z.object({ name: localized(80), visible: z.boolean().default(true) });
export const sortBody = z.object({ ids: z.array(z.uuid()).max(500) });
export const availabilityBody = z.object({ available: z.boolean() });

const optionGroup = z.object({
  id: z.uuid(),
  name: localized(80),
  min: z.int().min(0).max(20),
  max: z.int().min(1).max(20),
  options: z.array(z.object({ id: z.uuid(), name: localized(80), priceCents: cents })).min(1).max(30),
}).refine((g) => g.min <= g.max && g.min <= g.options.length);

export const itemBody = z.object({
  categoryId: z.uuid(),
  name: localized(120),
  description: maybeLocalized(600),
  priceCents: cents,
  vatRate: z.literal(VAT_RATES),
  depositCents: cents.default(0),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  additives: z.array(z.enum(ADDITIVES)).default([]),
  tags: z.array(z.enum(TAGS)).default([]),
  photoId: z.uuid().nullable().default(null),
  available: z.boolean().default(true),
  optionGroups: z.array(optionGroup).max(10).default([])
    .refine((groups) => uniqueIds(groups) && uniqueIds(groups.flatMap((g) => g.options))),
});

const orderLine = z.object({
  itemId: z.uuid(),
  quantity: z.int().min(1).max(50),
  optionIds: z.array(z.uuid()).max(50).default([]),
  note: text(200).default(''),
});
const orderBase = {
  /** Chosen by the client, so sending the same order twice creates it once. */
  key: z.uuid(),
  lines: z.array(orderLine).min(1).max(60),
  note: text(500).default(''),
  /** What the client showed. A difference means the menu changed in between. */
  totalCents: z.int().min(0),
};
export const guestOrderBody = z.object({
  ...orderBase,
  name: text(80).min(1),
  type: z.enum(ORDER_TYPES),
  tableCode: z.string().max(64).nullable().default(null),
  payment: z.enum(PAYMENT_CHOICES),
});
export const staffOrderBody = z.object({
  ...orderBase,
  name: text(80).default(''),
  type: z.enum(ORDER_TYPES),
  tableId: z.uuid().nullable().default(null),
});
export type OrderLineInput = z.output<typeof orderLine>;

export const statusBody = z.object({
  status: z.enum(ORDER_STATUSES),
  reason: text(300).default(''),
  minutes: z.int().min(1).max(240).optional(),
});
export const demoPayBody = z.object({ succeed: z.boolean() });
export const takePaymentBody = z.object({ method: z.enum(['cash', 'card']) });
export const refundBody = z.object({ amountCents: z.int().min(1), reason: text(300).min(1) });

export const tableBody = z.object({ name: text(40).min(1) });
export const templateBody = z.object({ event: z.enum(MESSAGE_EVENTS), locale: z.enum(LOCALES), body: text(480) });

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const settingsBody = z.object({
  name: text(80).min(1),
  street: text(120).min(1),
  postalCode: text(12).min(1),
  city: text(80).min(1),
  brandColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  defaultLocale: z.enum(LOCALES),
  logoUrl: z.string().regex(/^\/api\/photos\/[0-9a-f-]{36}$/).nullable(),
  hours: z.array(z.array(z.object({ from: time, to: time })).max(4)).length(7),
  prepMinutes: z.int().min(1).max(240),
  imprint: text(10_000).transform((v) => v || null),
  privacyPolicy: text(50_000).transform((v) => v || null),
});
export const pauseBody = z.object({ paused: z.boolean() });

const password = z.string().min(10).max(200);
export const staffCreateBody = z.object({ name: text(80).min(1), email: staffLoginBody.shape.email, role: z.enum(STAFF_ROLES), password });
export const staffUpdateBody = z.object({ name: text(80).min(1), role: z.enum(STAFF_ROLES), active: z.boolean(), password: password.optional() });

const day = z.iso.date();
export const rangeQuery = z.object({ from: day, to: day }).refine((r) => r.from <= r.to);
export const orderQuery = z.object({ q: text(60).default('') });
