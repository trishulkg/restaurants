import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { PaymentMethod, Report } from '@trishul/shared';
import { api, createTexts, Field, useFormat, useRestaurant } from '@trishul/ui';
import { useState } from 'react';
import { CELL, DataTable, Empty, Loaded, Page } from './parts.tsx';
import { useTexts } from './texts.ts';

const de = {
  today: 'Heute', week: '7 Tage', month: '30 Tage', from: 'Von', to: 'Bis', csv: 'Bestellungen als CSV', income: 'Eingenommen', back: 'Erstattet', net: 'Bleibt', orders: 'Bezahlte Bestellungen', average: 'Im Schnitt', days: 'Einnahmen pro Tag', close: 'Kassenabgleich', closeText: 'So viel sollte je Zahlungsart zusammengekommen sein.', vat: 'Mehrwertsteuer', vatText: 'In den bezahlten Bestellungen enthalten, vor Erstattungen. Ersetzt keine Buchhaltung.', top: 'Meistverkauft', none: 'In diesem Zeitraum wurde nichts bezahlt.',
  method: { cash: 'Bar', card: 'Karte', online: 'Online (Test)' } as Record<PaymentMethod, string>, methodHead: ['Zahlungsart', 'Eingenommen', 'Erstattet', 'Soll'], vatHead: ['Satz', 'Brutto', 'MwSt.'], topHead: ['Gericht', 'Anzahl', 'Umsatz'],
};
const en: typeof de = {
  today: 'Today', week: '7 days', month: '30 days', from: 'From', to: 'To', csv: 'Orders as CSV', income: 'Taken', back: 'Refunded', net: 'Remaining', orders: 'Paid orders', average: 'Average', days: 'Income per day', close: 'End-of-day check', closeText: 'What each payment method should add up to.', vat: 'VAT', vatText: 'Included in paid orders, before refunds. Does not replace bookkeeping.', top: 'Best sellers', none: 'Nothing was paid in this period.',
  method: { cash: 'Cash', card: 'Card', online: 'Online (test)' }, methodHead: ['Method', 'Taken', 'Refunded', 'Expected'], vatHead: ['Rate', 'Gross', 'VAT'], topHead: ['Dish', 'Quantity', 'Revenue'],
};
const useOwnTexts = createTexts({ de, en });

export function Reports() {
  const t = useTexts();
  const own = useOwnTexts();
  const { text, money } = useFormat();
  const { timezone } = useRestaurant();
  // Swedish dates are written YYYY-MM-DD, as the API expects.
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('sv-SE', { timeZone: timezone });
  const [range, setRange] = useState(() => ({ from: day(0), to: day(0) }));
  const search = new URLSearchParams(range).toString();
  const report = useQuery({ queryKey: ['reports', range], queryFn: () => api<Report>(`/admin/reports?${search}`), enabled: !!range.from && !!range.to && range.from <= range.to, placeholderData: keepPreviousData });
  return (
    <Page title={t.reports} actions={<a href={`/api/admin/reports/orders.csv?${search}`} className="inline-flex min-h-12 items-center px-3 font-semibold text-brand-ink underline underline-offset-4">{own.csv}</a>}>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3 border-b border-rule pb-6">
        <div className="flex gap-2">{([[own.today, 0], [own.week, 6], [own.month, 29]] as const).map(([label, ago]) => {
          const on = range.from === day(ago) && range.to === day(0);
          return <button key={label} type="button" aria-pressed={on} onClick={() => setRange({ from: day(ago), to: day(0) })} className="min-h-12 rounded-control border border-field bg-white px-4 font-semibold hover:border-ink aria-pressed:border-brand-ink aria-pressed:bg-tint">{label}</button>;
        })}</div>
        <Field label={own.from} type="date" max={range.to} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Field label={own.to} type="date" min={range.from} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
      </div>
      <Loaded query={report}>{(r) => !r.orders && !r.refundedCents ? <Empty>{own.none}</Empty> : <>
        <dl className="flex flex-wrap gap-x-12 gap-y-4 py-6">{([[own.income, money(r.grossCents)], [own.back, money(r.refundedCents)], [own.net, money(r.grossCents - r.refundedCents)], [own.orders, r.orders], [own.average, money(r.orders ? r.grossCents / r.orders : 0)]] as const).map(([label, value]) => <div key={label}><dt className="text-ink-soft">{label}</dt><dd className="text-2xl font-semibold tabular-nums">{value}</dd></div>)}</dl>
        {r.byDay.length > 1 && <Days days={r.byDay} title={own.days} />}
        <div className="grid gap-x-12 gap-y-10 pt-4 xl:grid-cols-2">
          <section><h2 className="text-2xl">{own.close}</h2><p className="mt-1 mb-4 text-ink-soft">{own.closeText}</p>
            <DataTable head={own.methodHead}>{r.byMethod.map((m) => <tr key={m.method}><td className={CELL}>{own.method[m.method]}</td><td className={`${CELL} tabular-nums`}>{money(m.paidCents)}</td><td className={`${CELL} tabular-nums`}>{money(m.refundedCents)}</td><td className={`${CELL} font-semibold tabular-nums`}>{money(m.paidCents - m.refundedCents)}</td></tr>)}</DataTable></section>
          <section><h2 className="text-2xl">{own.vat}</h2><p className="mt-1 mb-4 text-ink-soft">{own.vatText}</p>
            <DataTable head={own.vatHead}>{r.vat.map((v) => <tr key={v.rate}><td className={CELL}>{v.rate} %</td><td className={`${CELL} tabular-nums`}>{money(v.grossCents)}</td><td className={`${CELL} tabular-nums`}>{money(v.vatCents)}</td></tr>)}</DataTable></section>
          <section><h2 className="mb-4 text-2xl">{own.top}</h2>
            <DataTable head={own.topHead}>{r.topItems.map((i) => <tr key={i.name.de}><td className={`${CELL} font-semibold`}>{text(i.name)}</td><td className={`${CELL} tabular-nums`}>{i.quantity}</td><td className={`${CELL} tabular-nums`}>{money(i.grossCents)}</td></tr>)}</DataTable></section>
        </div>
      </>}</Loaded>
    </Page>
  );
}

function Days({ days, title }: { days: Report['byDay']; title: string }) {
  const { money, day } = useFormat();
  const top = Math.max(...days.map((d) => d.grossCents), 1);
  return (
    <section className="mb-8"><h2 className="text-2xl">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft tabular-nums">max. {money(top)}</p>
      <ol className="mt-2 flex h-40 items-end gap-0.5 border-b border-ink">{days.map((d) => <li key={d.day} title={`${day(`${d.day}T12:00:00Z`)}: ${money(d.grossCents)}`} className="flex h-full grow flex-col justify-end"><span className="sr-only">{day(`${d.day}T12:00:00Z`)}: {money(d.grossCents)}</span><span aria-hidden="true" className="block bg-brand-ink" style={{ height: `${(d.grossCents / top) * 100}%` }} /></li>)}</ol>
      <p aria-hidden="true" className="mt-1 flex justify-between text-sm text-ink-soft"><span>{day(`${days[0]!.day}T12:00:00Z`)}</span><span>{day(`${days.at(-1)!.day}T12:00:00Z`)}</span></p>
    </section>
  );
}
