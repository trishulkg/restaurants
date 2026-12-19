import type { Additive, Allergen, LocalizedText, OptionGroup, OrderLine, Tag, WeeklyHours } from '@trishul/shared';
import { sql } from 'drizzle-orm';
import {
  boolean, customType, foreignKey, index, integer, jsonb, pgEnum, pgPolicy, pgTable, primaryKey, text, timestamp, unique, uuid, type AnyPgColumn,
} from 'drizzle-orm/pg-core';

/*
 * Tenant isolation: every table has row-level security keyed on the
 * `app.restaurant_id` setting, which withTenant() sets per transaction. Without
 * that setting, queries return nothing. Foreign keys between tenant tables
 * include restaurant_id, because Postgres skips RLS when checking them.
 */
const currentRestaurant = sql`nullif(current_setting('app.restaurant_id', true), '')::uuid`;

const tenantPolicy = () =>
  pgPolicy('tenant_isolation', {
    for: 'all',
    using: sql`restaurant_id = ${currentRestaurant}`,
    withCheck: sql`restaurant_id = ${currentRestaurant}`,
  });

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const restaurantId = () => uuid().notNull().references(() => restaurants.id, { onDelete: 'cascade' });

export const restaurantStatus = pgEnum('restaurant_status', ['active', 'suspended']);
export const locale = pgEnum('locale', ['de', 'en']);
export const staffRole = pgEnum('staff_role', ['owner', 'manager', 'cashier', 'kitchen']);

export const restaurants = pgTable('restaurants', {
  id: id(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  status: restaurantStatus().notNull().default('active'),
  street: text().notNull(),
  postalCode: text().notNull(),
  city: text().notNull(),
  country: text().notNull().default('DE'),
  currency: text().notNull().default('EUR'),
  timezone: text().notNull().default('Europe/Berlin'),
  defaultLocale: locale().notNull().default('de'),
  brandColor: text().notNull(),
  logoUrl: text(),
  hours: jsonb().$type<WeeklyHours>().notNull().default(Array.from({ length: 7 }, () => [{ from: '11:00', to: '22:00' }])),
  orderingPaused: boolean().notNull().default(false),
  /** Preparation time suggested when staff accept an order. */
  prepMinutes: integer().notNull().default(20),
  imprint: text(),
  privacyPolicy: text(),
  lastOrderNumber: integer().notNull().default(0),
  createdAt: createdAt(),
}, () => [
  pgPolicy('tenant_isolation', {
    for: 'all',
    using: sql`id = ${currentRestaurant}`,
    withCheck: sql`id = ${currentRestaurant}`,
  }),
]);

/** Maps a hostname to its restaurant. Read before a tenant is known, so all rows are readable. */
export const domains = pgTable('domains', {
  hostname: text().primaryKey(),
  restaurantId: restaurantId(),
}, () => [pgPolicy('lookup', { for: 'select', using: sql`true` })]);

export const staff = pgTable('staff', {
  id: id(),
  restaurantId: restaurantId(),
  email: text().notNull(),
  name: text().notNull(),
  role: staffRole().notNull(),
  passwordHash: text().notNull(),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
}, (t) => [
  unique('staff_email').on(t.restaurantId, t.email),
  unique('staff_tenant_id').on(t.restaurantId, t.id),
  tenantPolicy(),
]);

export const staffSessions = pgTable('staff_sessions', {
  tokenHash: text().primaryKey(),
  restaurantId: restaurantId(),
  staffId: uuid().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.restaurantId, t.staffId], foreignColumns: [staff.restaurantId, staff.id] }).onDelete('cascade'),
  tenantPolicy(),
]);

export const customers = pgTable('customers', {
  id: id(),
  restaurantId: restaurantId(),
  phone: text().notNull(),
  name: text(),
  /** Language for notifications. */
  locale: locale().notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique('customers_phone').on(t.restaurantId, t.phone),
  unique('customers_tenant_id').on(t.restaurantId, t.id),
  tenantPolicy(),
]);

export const customerSessions = pgTable('customer_sessions', {
  tokenHash: text().primaryKey(),
  restaurantId: restaurantId(),
  customerId: uuid().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.restaurantId, t.customerId], foreignColumns: [customers.restaurantId, customers.id] }).onDelete('cascade'),
  tenantPolicy(),
]);

export const otpChallenges = pgTable('otp_challenges', {
  id: id(),
  restaurantId: restaurantId(),
  phone: text().notNull(),
  codeHash: text().notNull(),
  attempts: integer().notNull().default(0),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  consumedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index('otp_recent').on(t.restaurantId, t.phone, t.createdAt), tenantPolicy()]);

export const auditLogs = pgTable('audit_logs', {
  id: id(),
  restaurantId: restaurantId(),
  staffId: uuid(),
  action: text().notNull(),
  details: jsonb().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index('audit_recent').on(t.restaurantId, t.createdAt), tenantPolicy()]);

export const orderStatus = pgEnum('order_status', ['awaiting_payment', 'placed', 'accepted', 'preparing', 'ready', 'completed', 'rejected', 'cancelled']);
export const orderType = pgEnum('order_type', ['pickup', 'dine_in']);
export const orderSource = pgEnum('order_source', ['guest', 'staff']);
export const paymentChoice = pgEnum('payment_choice', ['counter', 'online']);
export const paymentMethod = pgEnum('payment_method', ['cash', 'card', 'online']);
export const messageEvent = pgEnum('message_event', ['accepted', 'ready', 'rejected', 'cancelled', 'refunded']);
export const messageStatus = pgEnum('message_status', ['simulated', 'sent', 'failed']);

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

/** Kept in Postgres while volumes are small; only routes/photos.ts knows, so it can move to object storage. */
export const photos = pgTable('photos', {
  id: id(),
  restaurantId: restaurantId(),
  mime: text().notNull(),
  data: bytea().notNull(),
  createdAt: createdAt(),
}, (t) => [unique('photos_tenant_id').on(t.restaurantId, t.id), tenantPolicy()]);

export const categories = pgTable('categories', {
  id: id(),
  restaurantId: restaurantId(),
  name: jsonb().$type<LocalizedText>().notNull(),
  visible: boolean().notNull().default(true),
  position: integer().notNull().default(0),
  createdAt: createdAt(),
}, (t) => [unique('categories_tenant_id').on(t.restaurantId, t.id), tenantPolicy()]);

export const items = pgTable('items', {
  id: id(),
  restaurantId: restaurantId(),
  categoryId: uuid().notNull(),
  name: jsonb().$type<LocalizedText>().notNull(),
  description: jsonb().$type<LocalizedText>().notNull(),
  priceCents: integer().notNull(),
  vatRate: integer().notNull(),
  depositCents: integer().notNull().default(0),
  allergens: jsonb().$type<Allergen[]>().notNull().default([]),
  additives: jsonb().$type<Additive[]>().notNull().default([]),
  tags: jsonb().$type<Tag[]>().notNull().default([]),
  photoId: uuid(),
  available: boolean().notNull().default(true),
  /** Always read and saved with the item, so it lives on the item. */
  optionGroups: jsonb().$type<OptionGroup[]>().notNull().default([]),
  position: integer().notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.restaurantId, t.categoryId], foreignColumns: [categories.restaurantId, categories.id] }),
  foreignKey({ columns: [t.restaurantId, t.photoId], foreignColumns: [photos.restaurantId, photos.id] }),
  index('items_category').on(t.restaurantId, t.categoryId),
  tenantPolicy(),
]);

export const tables = pgTable('tables', {
  id: id(),
  restaurantId: restaurantId(),
  name: text().notNull(),
  /** The secret part of the QR code, so guests cannot guess other tables. */
  code: text().notNull().unique(),
  createdAt: createdAt(),
}, () => [tenantPolicy()]);

/** Copies names and prices, so later menu edits never change an order. */
export const orders = pgTable('orders', {
  id: id(),
  restaurantId: restaurantId(),
  number: integer().notNull(),
  idempotencyKey: uuid().notNull(),
  source: orderSource().notNull(),
  customerId: uuid(),
  guestName: text().notNull(),
  type: orderType().notNull(),
  tableName: text(),
  status: orderStatus().notNull(),
  paymentChoice: paymentChoice().notNull(),
  note: text().notNull().default(''),
  totalCents: integer().notNull(),
  paidCents: integer().notNull().default(0),
  refundedCents: integer().notNull().default(0),
  reason: text(),
  readyAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.restaurantId, t.customerId], foreignColumns: [customers.restaurantId, customers.id] }),
  unique('orders_tenant_id').on(t.restaurantId, t.id),
  unique('orders_number').on(t.restaurantId, t.number),
  unique('orders_idempotency').on(t.restaurantId, t.idempotencyKey),
  index('orders_status').on(t.restaurantId, t.status),
  index('orders_customer').on(t.restaurantId, t.customerId, t.createdAt),
  index('orders_recent').on(t.restaurantId, t.createdAt),
  tenantPolicy(),
]);

const orderKey = (t: { restaurantId: AnyPgColumn; orderId: AnyPgColumn }) =>
  foreignKey({ columns: [t.restaurantId, t.orderId], foreignColumns: [orders.restaurantId, orders.id] }).onDelete('cascade');

export const orderItems = pgTable('order_items', {
  id: id(),
  restaurantId: restaurantId(),
  orderId: uuid().notNull(),
  /** Only for reordering and reports; the item may be gone. */
  itemId: uuid().notNull(),
  position: integer().notNull(),
  name: jsonb().$type<LocalizedText>().notNull(),
  options: jsonb().$type<OrderLine['options']>().notNull(),
  quantity: integer().notNull(),
  unitPriceCents: integer().notNull(),
  depositCents: integer().notNull(),
  vatRate: integer().notNull(),
  note: text().notNull().default(''),
}, (t) => [orderKey(t), index('order_items_order').on(t.restaurantId, t.orderId), tenantPolicy()]);

export const orderEvents = pgTable('order_events', {
  id: id(),
  restaurantId: restaurantId(),
  orderId: uuid().notNull(),
  status: orderStatus().notNull(),
  /** Null when the guest or a payment caused it. */
  staffId: uuid(),
  createdAt: createdAt(),
}, (t) => [orderKey(t), index('order_events_order').on(t.restaurantId, t.orderId), tenantPolicy()]);

export const payments = pgTable('payments', {
  id: id(),
  restaurantId: restaurantId(),
  orderId: uuid().notNull(),
  method: paymentMethod().notNull(),
  amountCents: integer().notNull(),
  staffId: uuid(),
  createdAt: createdAt(),
}, (t) => [orderKey(t), index('payments_order').on(t.restaurantId, t.orderId), index('payments_recent').on(t.restaurantId, t.createdAt), tenantPolicy()]);

export const refunds = pgTable('refunds', {
  id: id(),
  restaurantId: restaurantId(),
  orderId: uuid().notNull(),
  method: paymentMethod().notNull(),
  amountCents: integer().notNull(),
  reason: text().notNull(),
  staffId: uuid(),
  createdAt: createdAt(),
}, (t) => [orderKey(t), index('refunds_order').on(t.restaurantId, t.orderId), index('refunds_recent').on(t.restaurantId, t.createdAt), tenantPolicy()]);

/** Only texts a restaurant changed; the defaults are in messages.ts. */
export const messageTemplates = pgTable('message_templates', {
  restaurantId: restaurantId(),
  event: messageEvent().notNull(),
  locale: locale().notNull(),
  body: text().notNull(),
}, (t) => [primaryKey({ columns: [t.restaurantId, t.event, t.locale] }), tenantPolicy()]);

export const messages = pgTable('messages', {
  id: id(),
  restaurantId: restaurantId(),
  orderId: uuid().notNull(),
  event: messageEvent().notNull(),
  phone: text().notNull(),
  body: text().notNull(),
  status: messageStatus().notNull(),
  createdAt: createdAt(),
}, (t) => [orderKey(t), index('messages_recent').on(t.restaurantId, t.createdAt), tenantPolicy()]);
