# White-label restaurant ordering: plan

Status: phases 2 to 5 are built as a demo: menu, ordering, live board, payments and messages (both simulated), tables, reports, team. Next: real SMS and payment providers, then launch work (phase 6).

Not built yet from sections 5 and 6: holidays, coupons, SMS and payment providers, and a certified cash register (TSE). Tests for the apps' screens come at the end.

## 1. Goal

One platform that many restaurants use under their own brand:

1. **Guest app:** customers browse the menu, log in by phone, order, pay and track.
2. **Restaurant app:** staff manage menu, orders, payments and customer notifications.

Both apps use one shared API and database.

## 2. Assumptions to confirm

| Question | Assumed for now | Affects |
|---|---|---|
| First country? | **Germany** (confirmed). German and English in both apps | Payment gateway, tax, SMS provider |
| Delivery in v1? | No, pickup and dine-in only | Addresses, zones, fees, drivers |
| Who receives payments? | Each restaurant, through its own gateway account | Onboarding, refunds, compliance |
| Multiple branches? | One location per restaurant in v1 | Menu and order data model |

## 3. Stack

| Part | Choice |
|---|---|
| Monorepo | npm workspaces |
| `apps/guest`, `apps/admin` | React, Vite, TypeScript, Tailwind, TanStack Query |
| `apps/api` | Node, Fastify, Zod, Drizzle ORM |
| `packages/shared` | Types, validation, order status rules |
| Database | Postgres |
| Live updates | Server-sent events, with polling as fallback |
| Background jobs | None yet; needed once messages are really sent |
| Images | In Postgres for now; move to S3-compatible storage when volumes grow |
| Tests | Vitest, Playwright |

Postgres over DynamoDB: orders, menus, payments and reports are relational and need transactions.

## 3a. Germany: plan for these

Confirm the legal points with a German tax adviser or lawyer before launch.

- **Menu (phase 2):** allergen and additive labels per item, prices including VAT, deposit (Pfand) on drinks.
- **VAT:** a rate per item, since food and drinks can differ. Store the rate on each order line.
- **Cash and receipts (phases 3 to 5):** recording cash sales can make this a cash register under German law (KassenSichV), which needs a certified security device (TSE). Decide whether to integrate one or leave cash to the restaurant's existing register.
- **Privacy:** data processing agreements, EU hosting, deletion periods for phone numbers and login codes.
- **Legal pages:** every guest app needs the restaurant's own Impressum and privacy policy.

## 4. White-labelling and tenant isolation

- The subdomain or custom domain identifies the restaurant.
- Per-restaurant settings: name, logo, colours, font, currency, timezone, tax, hours.
- Every tenant-owned row has a `restaurant_id`, enforced by Postgres row-level security.
- Customer accounts are separate per restaurant, so restaurants never see each other's customers.
- Platform admin (create or suspend a restaurant) starts as a script.

## 5. Guest app

| Screen | Contents |
|---|---|
| Menu | Categories, search, photos, dietary tags, sold-out states, open/closed banner |
| Item | Variants, add-ons, quantity, notes |
| Cart | Edit items, taxes and fees, pickup or dine-in |
| Login | Phone number, then OTP; only asked for at checkout |
| Checkout | Name, payment method, confirm |
| Order status | Live progress and estimated ready time |
| My orders | History, receipt, reorder |

A table QR code opens the menu with the table already set.

## 6. Restaurant app

### v1: must have

- **Orders:** live board, sound alert, accept/reject with reason, prep time, cancel, search
- **Menu:** categories, items, variants, add-ons, photos, ordering, one-tap sold out
- **Payments:** status, mark cash paid, full and partial refunds
- **Notifications:** automatic status updates, editable templates, delivery log
- **Settings:** hours, holidays, pause ordering, taxes, fees, branding
- **Staff:** accounts and roles
- **Audit log:** refunds, cancellations, price changes

### v1.5: makes it complete for daily use

- Kitchen display
- Receipt and kitchen ticket printing
- Manual orders for phone and walk-in customers
- Table and QR management
- Customer list with order history
- Coupons
- Sales reports, end-of-day cash reconciliation, CSV export

### Later

Delivery zones and drivers, scheduled orders, inventory, loyalty, marketing campaigns (with opt-in), reviews, multiple branches, POS integrations.

### Roles

| Permission | Owner | Manager | Cashier | Kitchen |
|---|---|---|---|---|
| View and progress orders | Yes | Yes | Yes | Yes |
| Mark sold out | Yes | Yes | Yes | Yes |
| Take cash payment | Yes | Yes | Yes | No |
| Edit menu and prices | Yes | Yes | No | No |
| Refund | Yes | Yes | No | No |
| Reports | Yes | Yes | No | No |
| Staff, branding, payment setup | Yes | No | No | No |

## 7. Data model

- **Tenant:** `restaurants`, `domains`, `staff`, `audit_logs`
- **Customer:** `customers`, `otp_challenges`, `sessions`
- **Menu:** `categories`, `items` (with their options), `photos`, `tables`
- **Orders:** `orders`, `order_items`, `order_events`
- **Money:** `payments`, `refunds`
- **Messages:** `message_templates`, `messages`

Rules:

- Money is stored in integer minor units. The server calculates all totals.
- Order items copy name, options and price at purchase.
- Order creation uses an idempotency key. Payment webhooks are verified and deduplicated.
- Payment status is separate from order status.

## 8. Order flow

`placed → accepted → preparing → ready → completed`

- `placed → rejected` by staff, with a reason
- `placed → cancelled` by the customer; after acceptance, by staff only
- An online-paid order reaches the restaurant only after payment is confirmed
- Rejecting or cancelling a paid order starts a refund
- Each change writes an `order_events` row and may queue a notification

## 9. Login

- **Customers:** phone and OTP. The full flow (expiry, attempt limits, rate limits) is built from the start with a swappable SMS sender.
- **Demo OTP:** `123456` works only when `OTP_MODE=demo`.
- **Staff:** separate email and password login. The demo OTP never works here.

**Risk:** with a shared OTP, anyone can log in as any phone number and see that person's orders. Use test data only until real SMS is connected.

## 10. Build phases

| Phase | Scope | Done when |
|---|---|---|
| 1. Foundation | Monorepo, database, tenancy, both logins, two demo restaurants | Each demo restaurant shows its own brand, and tests prove neither can read the other's data |
| 2. Menu | Admin menu editing, themed guest menu | A menu edit appears in the guest app |
| 3. Ordering | Cart, checkout, live board, tracking, pay at counter | An order goes from guest to completed, live on both sides |
| 4. Payments and notifications | Test-mode gateway, refunds, SMS/WhatsApp adapter | A test payment, refund and message all succeed |
| 5. Operations | v1.5 features | A restaurant can run a full day, including closing |
| 6. Launch | Real OTP, rate limits, backups, monitoring, deployment | Demo OTP is off and a backup restore has been tested |

Phase 3 is the first complete demo. Run Impeccable init before the first screens, then critique and polish each app.
