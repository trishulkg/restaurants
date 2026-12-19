import { formatPhone } from '@trishul/shared/server';
import { LOCALES, MESSAGE_EVENTS, type Locale, type MessageEvent, type MessageTemplate } from '@trishul/shared';
import { and, eq } from 'drizzle-orm';
import type { Restaurant } from './app.ts';
import type { Tx } from './db/client.ts';
import { customers, messages, messageTemplates, orders } from './db/schema.ts';

export const DEFAULT_TEMPLATES: Record<Locale, Record<MessageEvent, string>> = {
  de: {
    accepted: 'Hallo {name}, {restaurant} hat Bestellung {number} angenommen. Fertig gegen {time} Uhr.',
    ready: 'Hallo {name}, Bestellung {number} ist fertig. Guten Appetit! {restaurant}',
    rejected: 'Hallo {name}, {restaurant} kann Bestellung {number} leider nicht annehmen. Grund: {reason}',
    cancelled: 'Hallo {name}, Bestellung {number} wurde storniert. Grund: {reason} {restaurant}',
    refunded: 'Hallo {name}, wir erstatten dir {amount} für Bestellung {number}. {restaurant}',
  },
  en: {
    accepted: 'Hi {name}, {restaurant} accepted order {number}. Ready at about {time}.',
    ready: 'Hi {name}, order {number} is ready. Enjoy! {restaurant}',
    rejected: 'Hi {name}, sorry, {restaurant} cannot take order {number}. Reason: {reason}',
    cancelled: 'Hi {name}, order {number} was cancelled. Reason: {reason} {restaurant}',
    refunded: 'Hi {name}, we are refunding {amount} for order {number}. {restaurant}',
  },
};

export async function loadTemplates(tx: Tx): Promise<MessageTemplate[]> {
  const custom = await tx.select().from(messageTemplates);
  return MESSAGE_EVENTS.flatMap((event) => LOCALES.map((locale) => {
    const own = custom.find((t) => t.event === event && t.locale === locale);
    return { event, locale, body: own?.body ?? DEFAULT_TEMPLATES[locale][event], custom: !!own };
  }));
}

/**
 * Writes the message a guest should get. No SMS provider is connected, so it is
 * only recorded as "simulated". A provider would pick these rows up and send them.
 */
export async function queueMessage(tx: Tx, restaurant: Restaurant, order: typeof orders.$inferSelect, event: MessageEvent, amountCents = 0) {
  if (!order.customerId) return;
  const [customer] = await tx.select().from(customers).where(eq(customers.id, order.customerId));
  if (!customer) return;
  const [own] = await tx.select().from(messageTemplates).where(and(eq(messageTemplates.event, event), eq(messageTemplates.locale, customer.locale)));
  const language = customer.locale === 'de' ? 'de-DE' : 'en-GB';
  const values: Record<string, string> = {
    name: order.guestName,
    number: String(order.number),
    restaurant: restaurant.name,
    reason: order.reason ?? '',
    time: order.readyAt?.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', timeZone: restaurant.timezone }) ?? '',
    amount: new Intl.NumberFormat(language, { style: 'currency', currency: restaurant.currency }).format(amountCents / 100),
  };
  const body = (own?.body ?? DEFAULT_TEMPLATES[customer.locale][event]).replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
  await tx.insert(messages).values({ restaurantId: restaurant.id, orderId: order.id, event, phone: formatPhone(customer.phone), body, status: 'simulated' });
}
