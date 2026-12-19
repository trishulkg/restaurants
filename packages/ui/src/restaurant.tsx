import { brandPalette, type RestaurantPublic } from '@trishul/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, use, useLayoutEffect, type ReactNode } from 'react';
import { api, ApiFailure } from './api.ts';
import { Notice } from './components.tsx';
import { createTexts, LocaleProvider, useErrorText } from './i18n.tsx';

const useTexts = createTexts({
  de: { missing: 'Kein Restaurant gefunden', missingText: 'Prüfe die Adresse oder scanne den QR-Code noch einmal.', failed: 'Seite konnte nicht geladen werden', retry: 'Noch einmal versuchen' },
  en: { missing: 'No restaurant found', missingText: 'Check the address or scan the QR code again.', failed: 'This page could not load', retry: 'Try again' },
});

const RestaurantContext = createContext<RestaurantPublic | null>(null);

export function useRestaurant() {
  const restaurant = use(RestaurantContext);
  if (!restaurant) throw new Error('useRestaurant needs a RestaurantProvider');
  return restaurant;
}

/** Loads the restaurant behind this hostname, then applies its colour, title and language. */
export function RestaurantProvider({ children }: { children: ReactNode }) {
  const { data, error, refetch } = useQuery({ queryKey: ['restaurant'], queryFn: () => api<RestaurantPublic>('/restaurant'), staleTime: Infinity });

  useLayoutEffect(() => {
    if (!data) return;
    const { brand, on, ink, deep } = brandPalette(data.brandColor);
    const root = document.documentElement.style;
    root.setProperty('--brand', brand);
    root.setProperty('--brand-on', on);
    root.setProperty('--brand-ink', ink);
    root.setProperty('--brand-deep', deep);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', deep);
    document.title = data.name;
  }, [data]);

  if (error) return <LocaleProvider><LoadFailure error={error} onRetry={() => void refetch()} /></LocaleProvider>;
  // Stay blank while loading: it is brief, and any colour shown now would not be the restaurant's.
  if (!data) return <div className="min-h-dvh" aria-busy="true" />;
  return <LocaleProvider fallback={data.defaultLocale}><RestaurantContext value={data}>{children}</RestaurantContext></LocaleProvider>;
}

export function LoadFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTexts();
  const errorText = useErrorText();
  if (error instanceof ApiFailure && error.code === 'restaurant_not_found') return <Notice title={t.missing} text={t.missingText} />;
  return <Notice title={t.failed} text={errorText(error)} action={{ label: t.retry, onClick: onRetry }} />;
}
