import { localize, type LocalizedText } from '@trishul/shared';
import { useLocale } from './i18n.tsx';
import { useRestaurant } from './restaurant.tsx';

/** Prices, times and menu texts in the current language and the restaurant's timezone. */
export function useFormat() {
  const { locale } = useLocale();
  const { currency, timezone: timeZone } = useRestaurant();
  const tag = locale === 'de' ? 'de-DE' : 'en-GB';
  const time = new Intl.DateTimeFormat(tag, { timeZone, hour: '2-digit', minute: '2-digit' });
  const day = new Intl.DateTimeFormat(tag, { timeZone, day: 'numeric', month: 'short' });
  const money = new Intl.NumberFormat(tag, { style: 'currency', currency });
  return {
    text: (value: LocalizedText) => localize(value, locale),
    money: (cents: number) => money.format(cents / 100),
    time: (iso: string) => time.format(new Date(iso)),
    day: (iso: string) => day.format(new Date(iso)),
    dayTime: (iso: string) => `${day.format(new Date(iso))}, ${time.format(new Date(iso))}`,
  };
}
