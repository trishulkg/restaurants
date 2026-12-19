import { useRestaurant } from '@trishul/ui';
import { useTexts } from './texts.ts';

export function Overview() {
  const t = useTexts();
  const r = useRestaurant();
  const rows = [
    [t.address, `${r.street}, ${r.postalCode} ${r.city}`],
    [t.currency, r.currency],
    [t.timezone, r.timezone],
    [t.language, t.languages[r.defaultLocale]],
    [t.brandColor, <span className="inline-flex items-center gap-2.5"><span aria-hidden="true" className="size-5 rounded-control border border-field bg-brand" />{r.brandColor}</span>],
  ] as const;
  return (
    <>
      <h1 className="text-3xl">{t.overview}</h1>
      <p className="mt-2 max-w-[65ch] text-ink-soft">{t.overviewText}</p>
      <dl className="mt-8 max-w-3xl border-t border-rule">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-x-6 gap-y-1 border-b border-rule py-4 sm:grid-cols-[15rem_1fr]">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
