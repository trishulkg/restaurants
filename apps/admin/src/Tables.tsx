import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Table } from '@trishul/shared';
import { api, Button, createTexts, Field, useRestaurant } from '@trishul/ui';
import qrcode from 'qrcode-generator';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Empty, ErrorLine, Loaded, Page, RemoveButton } from './parts.tsx';
import { tablesQuery } from './queries.ts';
import { useTexts } from './texts.ts';

const useOwnTexts = createTexts({
  de: { intro: 'Jeder Tisch hat einen eigenen QR-Code. Wer ihn scannt, bestellt direkt an diesen Tisch.', number: 'Nummer oder Name', add: 'Tisch hinzufügen', print: 'Alle QR-Codes drucken', open: 'Öffnen', none: 'Noch keine Tische. Ohne Tische können Gäste nur zum Abholen bestellen.', scan: 'Scannen und bestellen', warn: 'Nach dem Löschen funktioniert der gedruckte QR-Code nicht mehr.' },
  en: { intro: 'Each table has its own QR code. Guests who scan it order straight to that table.', number: 'Number or name', add: 'Add table', print: 'Print all QR codes', open: 'Open', none: 'No tables yet. Without tables, guests can only order for pickup.', scan: 'Scan and order', warn: 'Once deleted, the printed QR code stops working.' },
});

// In development the guest app runs on its own port; otherwise both share one address.
const guestOrigin = () => location.port === '5174' ? `${location.protocol}//${location.hostname}:5173` : location.origin;
const tableUrl = (table: Table) => `${guestOrigin()}/?table=${encodeURIComponent(table.code)}`;

function Qr({ value, label }: { value: string; label: string }) {
  const code = qrcode(0, 'M');
  code.addData(value); code.make();
  const size = code.getModuleCount();
  let path = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (code.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return <svg viewBox={`-4 -4 ${size + 8} ${size + 8}`} role="img" aria-label={label} className="w-full bg-white" shapeRendering="crispEdges"><path d={path} fill="#000" /></svg>;
}

export function Tables() {
  const t = useTexts();
  const own = useOwnTexts();
  const restaurant = useRestaurant();
  const queryClient = useQueryClient();
  const tables = useQuery(tablesQuery);
  const [name, setName] = useState('');
  const act = useMutation({ mutationFn: ([path, body]: [string, object]) => api(`/admin/tables${path}`, body), onSuccess: () => setName(''), onSettled: () => queryClient.invalidateQueries({ queryKey: ['tables'] }) });
  return (
    <Page title={t.tables} intro={own.intro} actions={!!tables.data?.length && <Button variant="outline" onClick={() => window.print()}>{own.print}</Button>}>
      <form className="mb-6 flex max-w-md items-end gap-3" onSubmit={(e) => { e.preventDefault(); act.mutate(['', { name }]); }}>
        <div className="grow"><Field label={own.number} required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <Button type="submit" busy={act.isPending}>{own.add}</Button>
      </form>
      <ErrorLine error={act.error} />
      <Loaded query={tables}>{(list) => !list.length ? <Empty>{own.none}</Empty> : <>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-6 border-t border-rule pt-6">{list.map((table) => (
          <li key={table.id}><p className="text-lg font-semibold break-words">{t.table(table.name)}</p><div className="mt-2 border border-rule"><Qr value={tableUrl(table)} label={t.table(table.name)} /></div>
            <div className="-mx-3 flex justify-between"><a href={tableUrl(table)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-brand-ink underline underline-offset-4">{own.open}</a><RemoveButton className="min-h-11 px-3 text-sm" onRemove={() => act.mutate([`/${table.id}/delete`, {}])} /></div></li>))}</ul>
        <p className="mt-6 text-sm text-ink-soft">{own.warn}</p>
        {createPortal(<div className="paper">{list.map((table) => <div key={table.id} style={{ breakInside: 'avoid', display: 'inline-block', width: '80mm', padding: '6mm', textAlign: 'center' }}><p style={{ fontSize: '16pt' }}>{restaurant.name}</p><Qr value={tableUrl(table)} label={t.table(table.name)} /><p style={{ fontSize: '20pt', fontWeight: 700 }}>{t.table(table.name)}</p><p>{own.scan}</p></div>)}</div>, document.body)}
      </>}</Loaded>
    </Page>
  );
}
