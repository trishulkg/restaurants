import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chosenOptions, unitPrice, type MenuItem, type OrderType } from '@trishul/shared';
import { api, Button, createTexts, Dialog, Field, ItemDialog, Select, Stepper, useFormat, type Picked } from '@trishul/ui';
import { useState } from 'react';
import { ErrorLine, Loaded } from './parts.tsx';
import { menuQuery, tablesQuery } from './queries.ts';
import { useTexts } from './texts.ts';

const useOwnTexts = createTexts({
  de: { title: 'Bestellung aufnehmen', where: 'Für', find: 'Gericht suchen', add: 'Hinzufügen', empty: 'Tippe auf Gerichte, um sie hinzuzufügen.', guest: 'Name des Gasts', submit: 'Bestellung anlegen', soldOut: 'Ausverkauft' },
  en: { title: 'Take an order', where: 'For', find: 'Find a dish', add: 'Add', empty: 'Click dishes to add them.', guest: 'Guest name', submit: 'Create order', soldOut: 'Sold out' },
});

/** For guests who call or walk in. */
export function NewOrder({ onClose }: { onClose: () => void }) {
  const t = useTexts();
  const own = useOwnTexts();
  const { text, money } = useFormat();
  const queryClient = useQueryClient();
  const menu = useQuery(menuQuery);
  const tables = useQuery(tablesQuery);
  const [key] = useState(() => crypto.randomUUID());
  const [where, setWhere] = useState('');
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [choosing, setChoosing] = useState<MenuItem | null>(null);
  const [lines, setLines] = useState<(Picked & { id: string; item: MenuItem })[]>([]);
  const price = (l: (typeof lines)[number]) => (unitPrice(l.item, chosenOptions(l.item, l.optionIds) ?? []) + l.item.depositCents) * l.quantity;
  const totalCents = lines.reduce((n, l) => n + price(l), 0);
  const create = useMutation({
    mutationFn: () => api('/admin/orders', {
      key, name, type: (where ? 'dine_in' : 'pickup') satisfies OrderType, tableId: where || null, totalCents,
      lines: lines.map(({ item, quantity, optionIds, note }) => ({ itemId: item.id, quantity, optionIds, note })),
    }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['active'] }); onClose(); },
    onError: () => void menu.refetch(),
  });
  const add = (item: MenuItem, picked: Picked) => setLines((all) => [...all, { ...picked, item, id: crypto.randomUUID() }]);
  const wanted = search.trim().toLocaleLowerCase();

  return (
    <>
      <Dialog wide title={own.title} onClose={onClose} footer={<Button className="w-full gap-2" disabled={!lines.length} busy={create.isPending} onClick={() => create.mutate()}>{own.submit} <span className="tabular-nums">{money(totalCents)}</span></Button>}>
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <Field label={own.find} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
            <Loaded query={menu}>{(categories) => <>{categories.filter((c) => c.visible).map((c) => {
              const found = c.items.filter((i) => text(i.name).toLocaleLowerCase().includes(wanted));
              return found.length > 0 && <section key={c.id} className="mt-5"><h3 className="text-sm font-semibold text-ink-soft">{text(c.name)}</h3>
                {found.map((item) => <button key={item.id} type="button" disabled={!item.available} onClick={() => item.optionGroups.length ? setChoosing(item) : add(item, { optionIds: [], quantity: 1, note: '' })}
                  className="flex min-h-11 w-full items-center justify-between gap-3 border-b border-rule py-1.5 text-left enabled:hover:bg-tint disabled:text-ink-soft"><span>{text(item.name)}</span><span className="shrink-0 tabular-nums">{item.available ? money(item.priceCents) : own.soldOut}</span></button>)}</section>;
            })}</>}</Loaded>
          </div>
          <div className="grid content-start gap-5">
            <Select label={own.where} value={where} onChange={(e) => setWhere(e.target.value)}><option value="">{t.pickup}</option>{tables.data?.map((table) => <option key={table.id} value={table.id}>{t.table(table.name)}</option>)}</Select>
            <Field label={`${own.guest} (${t.optional})`} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            <ul className="border-t border-rule">{!lines.length && <li className="py-4 text-ink-soft">{own.empty}</li>}{lines.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 border-b border-rule py-3"><span className="min-w-0 break-words"><span className="font-semibold">{text(l.item.name)}</span>
                <span className="block text-sm text-ink-soft">{[...(chosenOptions(l.item, l.optionIds) ?? []).map((o) => text(o.name)), l.note].filter(Boolean).join(', ')}</span></span>
                <Stepper min={0} name={text(l.item.name)} value={l.quantity} onChange={(q) => setLines((all) => q ? all.map((x) => x.id === l.id ? { ...x, quantity: q } : x) : all.filter((x) => x.id !== l.id))} /></li>))}</ul>
            <ErrorLine error={create.error} />
          </div>
        </div>
      </Dialog>
      {choosing && <ItemDialog item={choosing} action={own.add} onClose={() => setChoosing(null)} onAdd={(picked) => { add(choosing, picked); setChoosing(null); }} />}
    </>
  );
}
