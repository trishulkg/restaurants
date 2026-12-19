import { useQuery } from '@tanstack/react-query';
import type { CustomerSummary } from '@trishul/shared';
import { api, createTexts, useFormat } from '@trishul/ui';
import { CELL, DataTable, Empty, Loaded, Page } from './parts.tsx';
import { useTexts } from './texts.ts';

const useOwnTexts = createTexts({
  de: { none: 'Noch keine Gäste. Wer sich zum Bestellen anmeldet, erscheint hier.', head: ['Name', 'Telefon', 'Bestellungen', 'Ausgegeben', 'Zuletzt'] },
  en: { none: 'No guests yet. Anyone who logs in to order appears here.', head: ['Name', 'Phone', 'Orders', 'Spent', 'Last order'] },
});
export function Customers() {
  const t = useTexts();
  const own = useOwnTexts();
  const { money, dayTime } = useFormat();
  const customers = useQuery({ queryKey: ['customers'], queryFn: () => api<CustomerSummary[]>('/admin/customers') });
  return <Page title={t.customers}><Loaded query={customers}>{(list) => !list.length ? <Empty>{own.none}</Empty> : (
    <DataTable head={own.head}>{list.map((c) => <tr key={c.id}><td className={`${CELL} font-semibold`}>{c.name ?? '–'}</td><td className={`${CELL} whitespace-nowrap tabular-nums`}>{c.phone}</td><td className={`${CELL} tabular-nums`}>{c.orders}</td><td className={`${CELL} tabular-nums`}>{money(c.spentCents)}</td><td className={`${CELL} whitespace-nowrap tabular-nums`}>{c.lastOrderAt ? dayTime(c.lastOrderAt) : '–'}</td></tr>)}</DataTable>
  )}</Loaded></Page>;
}
