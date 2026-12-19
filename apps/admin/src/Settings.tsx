import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isHexColor, type Locale, type WeeklyHours } from '@trishul/shared';
import { api, Button, createTexts, Field, Select, TextArea, useRestaurant } from '@trishul/ui';
import { useId, useState } from 'react';
import { PhotoField } from './ItemForm.tsx';
import { ErrorLine, Loaded, Page } from './parts.tsx';
import { settingsQuery } from './queries.ts';
import { useTexts } from './texts.ts';

const de = {
  brand: 'Auftritt', color: 'Markenfarbe', colorHint: 'Die ganze App richtet sich danach. Lesbar bleibt sie mit jeder Farbe.', logo: 'Logo', language: 'Standardsprache für Gäste', languages: { de: 'Deutsch', en: 'Englisch' },
  address: 'Adresse', street: 'Straße und Hausnummer', postalCode: 'Postleitzahl', city: 'Ort', hours: 'Öffnungszeiten', hoursHint: 'Bestellen geht nur zu diesen Zeiten. Gleiche Uhrzeit bei Beginn und Ende heißt: rund um die Uhr.', closed: 'Geschlossen', addTime: 'Zeit hinzufügen', from: 'von', to: 'bis', prep: 'Übliche Zubereitung in Minuten',
  legal: 'Rechtliches', legalHint: 'Jedes Restaurant braucht ein eigenes Impressum und eine Datenschutzerklärung. Lass beide rechtlich prüfen.', imprint: 'Impressum', privacy: 'Datenschutzerklärung', days: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
};
const en: typeof de = {
  brand: 'Branding', color: 'Brand colour', colorHint: 'The whole app follows it and stays legible with any colour.', logo: 'Logo', language: 'Default language for guests', languages: { de: 'German', en: 'English' },
  address: 'Address', street: 'Street and number', postalCode: 'Postcode', city: 'City', hours: 'Opening hours', hoursHint: 'Guests can only order at these times. The same start and end time means open all day.', closed: 'Closed', addTime: 'Add a time', from: 'from', to: 'to', prep: 'Usual preparation time in minutes',
  legal: 'Legal pages', legalHint: 'Every restaurant needs its own legal notice (Impressum) and privacy policy. Have both checked by a lawyer.', imprint: 'Legal notice (Impressum)', privacy: 'Privacy policy', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};
const useOwnTexts = createTexts({ de, en });

export function Settings() {
  const t = useTexts();
  const settings = useQuery(settingsQuery);
  return <Page title={t.settings}><Loaded query={settings}>{(s) => <Form hours={s.hours} prepMinutes={s.prepMinutes} />}</Loaded></Page>;
}

function Form(initial: { hours: WeeklyHours; prepMinutes: number }) {
  const t = useTexts();
  const own = useOwnTexts();
  const r = useRestaurant();
  const colorId = useId();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(() => ({ ...initial, name: r.name, street: r.street, postalCode: r.postalCode, city: r.city, brandColor: r.brandColor, defaultLocale: r.defaultLocale, logoUrl: r.logoUrl, imprint: r.imprint ?? '', privacyPolicy: r.privacyPolicy ?? '' }));
  const set = (patch: Partial<typeof draft>) => { setDraft((d) => ({ ...d, ...patch })); save.reset(); };
  const save = useMutation({ mutationFn: () => api('/admin/settings', draft), onSuccess: () => { for (const key of ['restaurant', 'settings']) void queryClient.invalidateQueries({ queryKey: [key] }); } });
  const setDay = (day: number, spans: WeeklyHours[number]) => set({ hours: draft.hours.map((h, i) => i === day ? spans : h) });
  const time = (day: number, i: number, key: 'from' | 'to') => <input type="time" required aria-label={`${own.days[day]}, ${own[key]}`} value={draft.hours[day]![i]![key]} onChange={(e) => setDay(day, draft.hours[day]!.map((s, j) => j === i ? { ...s, [key]: e.target.value } : s))} className="min-h-11 rounded-control border border-field bg-white px-2 tabular-nums hover:border-ink" />;
  const text = (key: 'name' | 'street' | 'postalCode' | 'city', label: string, max: number) => <Field label={label} required maxLength={max} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />;
  return (
    <form className="max-w-3xl" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <section className="grid gap-5 border-t border-rule py-7 sm:grid-cols-2">
        <h2 className="text-2xl sm:col-span-2">{own.brand}</h2>
        {text('name', t.name, 80)}
        <Select label={own.language} value={draft.defaultLocale} onChange={(e) => set({ defaultLocale: e.target.value as Locale })}><option value="de">{own.languages.de}</option><option value="en">{own.languages.en}</option></Select>
        <div><label htmlFor={colorId} className="block font-semibold">{own.color}</label><div className="mt-2 flex items-center gap-3"><input id={colorId} type="color" value={isHexColor(draft.brandColor) ? draft.brandColor : '#000000'} onChange={(e) => set({ brandColor: e.target.value })} className="h-12 w-20 rounded-control border border-field bg-white p-1" /><span className="tabular-nums">{draft.brandColor}</span></div><p className="mt-2 text-sm text-ink-soft">{own.colorHint}</p></div>
        <PhotoField label={own.logo} url={draft.logoUrl} onChange={(photo) => set({ logoUrl: photo?.url ?? null })} />
      </section>
      <section className="grid gap-5 border-t border-rule py-7 sm:grid-cols-[1fr_9rem_1fr]">
        <h2 className="text-2xl sm:col-span-3">{own.address}</h2>{text('street', own.street, 120)}{text('postalCode', own.postalCode, 12)}{text('city', own.city, 80)}
      </section>
      <section className="border-t border-rule py-7">
        <h2 className="text-2xl">{own.hours}</h2><p className="mt-1 mb-4 max-w-[65ch] text-ink-soft">{own.hoursHint}</p>
        {own.days.map((label, day) => <div key={label} className="grid items-start gap-x-4 border-b border-rule py-2 sm:grid-cols-[8rem_1fr_auto]"><p className="py-2.5 font-semibold">{label}</p>
          <div className="grid gap-2">{draft.hours[day]!.length ? draft.hours[day]!.map((_, i) => <div key={i} className="flex flex-wrap items-center gap-2">{time(day, i, 'from')}<span>{own.to}</span>{time(day, i, 'to')}<Button variant="quiet" className="min-h-11 px-2 text-sm" aria-label={`${t.remove}: ${label}`} onClick={() => setDay(day, draft.hours[day]!.filter((__, j) => j !== i))}>{t.remove}</Button></div>) : <p className="py-2.5 text-ink-soft">{own.closed}</p>}</div>
          <Button variant="quiet" className="min-h-11 px-2 text-sm" disabled={draft.hours[day]!.length >= 4} aria-label={`${own.addTime}: ${label}`} onClick={() => setDay(day, [...draft.hours[day]!, { from: '11:00', to: '22:00' }])}>{own.addTime}</Button></div>)}
        <div className="mt-6 max-w-xs"><Field label={own.prep} type="number" required min={1} max={240} value={draft.prepMinutes} onChange={(e) => set({ prepMinutes: Number(e.target.value) })} /></div>
      </section>
      <section className="grid gap-5 border-t border-rule py-7">
        <div><h2 className="text-2xl">{own.legal}</h2><p className="mt-1 max-w-[65ch] text-ink-soft">{own.legalHint}</p></div>
        <TextArea label={own.imprint} rows={6} maxLength={10_000} value={draft.imprint} onChange={(e) => set({ imprint: e.target.value })} />
        <TextArea label={own.privacy} rows={6} maxLength={50_000} value={draft.privacyPolicy} onChange={(e) => set({ privacyPolicy: e.target.value })} />
      </section>
      <div className="sticky bottom-0 -mx-2 flex items-center gap-4 border-t border-rule bg-white px-2 py-4"><Button type="submit" busy={save.isPending}>{t.save}</Button><p role="status" className="font-semibold">{save.isSuccess ? t.saved : ''}</p><ErrorLine error={save.error} /></div>
    </form>
  );
}
