import { LOCALES, type Locale } from '@trishul/shared';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { ApiFailure } from './api.ts';

const STORAGE_KEY = 'locale';
const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);

/** What this person chose before, or else their browser's language if we have it. */
function preferredLocale(): Locale | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch { /* storage can be blocked; the browser language still works */ }
  return navigator.languages.map((l) => l.slice(0, 2)).find(isLocale) ?? null;
}

const LocaleContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void } | null>(null);

export function LocaleProvider({ fallback = 'de', children }: { fallback?: Locale; children: ReactNode }) {
  const [chosen, setChosen] = useState(preferredLocale);
  const locale = chosen ?? fallback;
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  const setLocale = (next: Locale) => {
    setChosen(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* the choice lasts until the page closes */ }
  };
  return <LocaleContext value={{ locale, setLocale }}>{children}</LocaleContext>;
}

export function useLocale() {
  const value = use(LocaleContext);
  if (!value) throw new Error('useLocale needs a LocaleProvider');
  return value;
}

/** Builds a hook that returns the current language's texts. TypeScript requires both languages to match. */
export const createTexts = <T,>(texts: Record<Locale, T>) => () => texts[useLocale().locale];

const useErrorTexts = createTexts<Record<ApiFailure['code'], string>>({
  de: {
    offline: 'Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.',
    server_error: 'Bei uns ist etwas schiefgegangen. Versuche es gleich noch einmal.',
    restaurant_not_found: 'Unter dieser Adresse gibt es kein Restaurant.',
    invalid_request: 'Prüfe deine Eingabe und versuche es noch einmal.',
    invalid_phone: 'Das ist keine gültige Handynummer. Beispiel: 0151\u00a023456789',
    invalid_code: 'Der Code stimmt nicht. Prüfe die sechs Ziffern.',
    code_expired: 'Dieser Code gilt nicht mehr. Fordere einen neuen an.',
    too_many_requests: 'Zu viele Versuche. Warte ein paar Minuten und versuche es noch einmal.',
    invalid_login: 'E-Mail oder Passwort stimmt nicht.',
    not_logged_in: 'Du bist nicht mehr angemeldet. Melde dich noch einmal an.',
    forbidden: 'Dafür fehlt dir die Berechtigung.',
    not_found: 'Das haben wir nicht gefunden.',
    closed: 'Das Restaurant nimmt gerade keine Bestellungen an.',
    item_unavailable: 'Ein Gericht ist nicht mehr so verfügbar. Prüfe den Warenkorb.',
    prices_changed: 'Die Preise haben sich geändert. Prüfe die Summe und bestelle noch einmal.',
    table_not_found: 'Diesen Tisch kennen wir nicht. Scanne den QR-Code noch einmal.',
    order_changed: 'Die Bestellung hat sich inzwischen geändert. Hier ist der neue Stand.',
    payment_required: 'Die Bestellung ist noch nicht bezahlt.',
    payment_failed: 'Die Zahlung hat nicht geklappt. Es wurde nichts abgebucht.',
    invalid_amount: 'So viel kann nicht mehr erstattet werden.',
    email_taken: 'Diese E-Mail-Adresse hat schon ein Konto.',
    category_not_empty: 'Verschiebe oder lösche zuerst die Gerichte in dieser Kategorie.',
    invalid_photo: 'Das Bild lässt sich nicht verwenden. Nimm ein JPEG, PNG oder WebP.',
  },
  en: {
    offline: 'No connection. Check your internet and try again.',
    server_error: 'Something went wrong on our side. Try again in a moment.',
    restaurant_not_found: 'There is no restaurant at this address.',
    invalid_request: 'Check what you entered and try again.',
    invalid_phone: 'That is not a valid mobile number. Example: 0151\u00a023456789',
    invalid_code: 'That code is not right. Check the six digits.',
    code_expired: 'This code no longer works. Request a new one.',
    too_many_requests: 'Too many attempts. Wait a few minutes and try again.',
    invalid_login: 'Email or password is incorrect.',
    not_logged_in: 'You are no longer logged in. Log in again.',
    forbidden: 'You do not have permission to do that.',
    not_found: 'We could not find that.',
    closed: 'The restaurant is not taking orders right now.',
    item_unavailable: 'A dish is no longer available like this. Check your cart.',
    prices_changed: 'Prices have changed. Check the total and order again.',
    table_not_found: 'We do not know this table. Scan the QR code again.',
    order_changed: 'The order has changed in the meantime. This is the current state.',
    payment_required: 'The order is not paid yet.',
    payment_failed: 'The payment did not go through. Nothing was charged.',
    invalid_amount: 'That is more than can still be refunded.',
    email_taken: 'This email address already has an account.',
    category_not_empty: 'Move or delete the dishes in this category first.',
    invalid_photo: 'This picture cannot be used. Choose a JPEG, PNG or WebP.',
  },
});

export function useErrorText() {
  const texts = useErrorTexts();
  return (error: unknown) => texts[error instanceof ApiFailure ? error.code : 'server_error'];
}
