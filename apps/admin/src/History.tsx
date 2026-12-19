import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { paymentState, type StaffOrder } from '@trishul/shared';
import { api, createTexts, Field, useFormat, useOrderTexts } from '@trishul/ui';
import { useDeferredValue, useState } from 'react';
import { OrderDialog } from './OrderDialog.tsx';
import { CELL, DataTable, Empty, Loaded, Page } from './parts.tsx';
import { useTexts } from './texts.ts';

const useOwnTexts = createTexts({
  de: { search: 'Suche nach Nummer, Name oder Telefon', none: 'Keine Bestellung gefunden.', head: ['Nr.', 'Zeit', 'Gast', 'Status', 'Bezahlung', 'Summe'], limit: 'Es werden höchstens die letzten 100 Treffer gezeigt.' },
  en: { search: 'Search by number, name or phone', none: 'No order found.', head: ['No.', 'Time', 'Guest', 'Status', 'Payment', 'Total'], limit: 'Shows the latest 100 matches at most.' },
});

export function History() {
  const t = useTexts();
  const own = useOwnTexts();
  const labels = useOrderTexts();
  const { money, dayTime } = useFormat();
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const [openId, setOpenId] = useState<string | null>(null);
  const orders = useQuery({ queryKey: ['history', q], queryFn: () => api<StaffOrder[]>(`/admin/orders?q=${encodeURIComponent(q)}`), placeholderData: keepPreviousData });
  return (
    <Page title={t.history}>
      <div className="mb-6 max-w-md"><Field type="search" label={own.search} hint={own.limit} maxLength={60} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <Loaded query={orders}>{(list) => !list.length ? <Empty>{own.none}</Empty> : (
        <DataTable head={own.head}>{list.map((o) => (
          <tr key={o.id} className="hover:bg-tint">
            <td className={CELL}><button type="button" className="min-h-8 font-semibold tabular-nums text-brand-ink underline underline-offset-4" onClick={() => setOpenId(o.id)}>{o.number}</button></td>
            <td className={`${CELL} whitespace-nowrap tabular-nums`}>{dayTime(o.createdAt)}</td>
            <td className={CELL}>{o.guestName} <span className="text-ink-soft">{o.tableName ? t.table(o.tableName) : t.pickup}</span></td>
            <td className={CELL}>{labels.status[o.status]}</td>
            <td className={CELL}>{labels.payment[paymentState(o)]}</td>
            <td className={`${CELL} tabular-nums`}>{money(o.totalCents)}</td>
          </tr>))}</DataTable>
      )}</Loaded>
      {openId && <OrderDialog id={openId} onClose={() => setOpenId(null)} />}
    </Page>
  );
}
