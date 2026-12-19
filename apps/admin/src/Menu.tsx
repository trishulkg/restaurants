import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LocalizedText, MenuCategory, MenuItem } from '@trishul/shared';
import { api, Button, Choice, createTexts, Dialog, Field, useFormat } from '@trishul/ui';
import { useState } from 'react';
import { ItemForm } from './ItemForm.tsx';
import { useCan } from './member.ts';
import { Empty, ErrorLine, Loaded, Page, RemoveButton } from './parts.tsx';
import { menuQuery } from './queries.ts';
import { useTexts } from './texts.ts';

const useOwnTexts = createTexts({
  de: { intro: 'Änderungen sehen die Gäste sofort.', newCategory: 'Neue Kategorie', newItem: 'Gericht hinzufügen', editCategory: 'Kategorie bearbeiten', hidden: 'Versteckt', visible: 'Für Gäste sichtbar', soldOut: 'Ausverkauft', available: 'Verfügbar', up: 'Nach oben', down: 'Nach unten', none: 'Noch keine Speisekarte. Lege zuerst eine Kategorie an, zum Beispiel „Vorspeisen“.', noItems: 'Noch keine Gerichte. Leere Kategorien sehen Gäste nicht.', de: 'Name auf Deutsch', en: 'Name auf Englisch' },
  en: { intro: 'Guests see changes right away.', newCategory: 'New category', newItem: 'Add a dish', editCategory: 'Edit category', hidden: 'Hidden', visible: 'Visible to guests', soldOut: 'Sold out', available: 'Available', up: 'Move up', down: 'Move down', none: 'No menu yet. Start with a category, for example “Starters”.', noItems: 'No dishes yet. Guests do not see empty categories.', de: 'Name in German', en: 'Name in English' },
});

/** The list of ids with one moved a step. */
function moved(ids: string[], id: string, step: -1 | 1) {
  const from = ids.indexOf(id);
  const next = [...ids];
  [next[from], next[from + step]] = [next[from + step]!, next[from]!];
  return next;
}

export function MenuPage() {
  const t = useTexts();
  const own = useOwnTexts();
  const can = useCan();
  const { text, money } = useFormat();
  const queryClient = useQueryClient();
  const menu = useQuery(menuQuery);
  const [category, setCategory] = useState<MenuCategory | 'new' | null>(null);
  const [item, setItem] = useState<{ item: MenuItem | null; categoryId: string } | null>(null);
  const act = useMutation({ mutationFn: ([path, body]: [string, object]) => api(`/admin/${path}`, body), onSettled: () => queryClient.invalidateQueries({ queryKey: ['menu'] }) });
  const editor = can('menu.edit');
  const arrows = (path: string, ids: string[], id: string, name: string) => ([[-1, own.up, '↑'], [1, own.down, '↓']] as const).map(([step, label, sign]) => (
    <button key={step} type="button" aria-label={`${label}: ${name}`} disabled={ids[ids.indexOf(id) + step] === undefined || act.isPending} onClick={() => act.mutate([`${path}/sort`, { ids: moved(ids, id, step) }])} className="grid size-9 place-items-center rounded-control enabled:hover:bg-tint disabled:opacity-25">{sign}</button>));

  return (
    <Page title={t.menu} intro={own.intro} actions={editor && <Button onClick={() => setCategory('new')}>{own.newCategory}</Button>}>
      <ErrorLine error={act.error} />
      <Loaded query={menu}>{(categories) => !categories.length ? <Empty>{own.none}</Empty> : <>{categories.map((c) => (
        <section key={c.id} className="mb-10">
          <div className="flex flex-wrap items-center justify-between gap-x-4 border-b-2 border-brand-ink pb-1">
            <h2 className="text-2xl">{text(c.name)}{!c.visible && <span className="ml-3 font-sans text-base text-ink-soft">{own.hidden}</span>}</h2>
            {editor && <div className="flex items-center">
              {arrows('categories', categories.map((x) => x.id), c.id, text(c.name))}
              <Button variant="quiet" className="min-h-11 px-3 text-sm" aria-label={`${own.editCategory}: ${text(c.name)}`} onClick={() => setCategory(c)}>{t.edit}</Button>
              <Button variant="outline" className="ml-2 min-h-11 px-4 text-sm" onClick={() => setItem({ item: null, categoryId: c.id })}>{own.newItem}</Button>
            </div>}
          </div>
          {!c.items.length && <p className="py-4 text-ink-soft">{own.noItems}</p>}
          <ul>{c.items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-rule py-2">
              {i.photoUrl && <img src={i.photoUrl} alt="" className="size-11 rounded-control object-cover" />}
              <span className={`min-w-40 grow break-words ${i.available ? '' : 'text-ink-soft'}`}><span className="font-semibold">{text(i.name)}</span><span className="block max-w-[60ch] text-sm text-ink-soft">{text(i.description)}</span></span>
              <span className="w-20 text-right tabular-nums">{money(i.priceCents)}</span>
              <label className="flex min-h-11 w-32 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-5" aria-label={`${own.available}: ${text(i.name)}`} checked={i.available} disabled={act.isPending} onChange={(e) => act.mutate([`items/${i.id}/availability`, { available: e.target.checked }])} />{i.available ? own.available : <strong>{own.soldOut}</strong>}</label>
              {editor && <span className="flex items-center">{arrows('items', c.items.map((x) => x.id), i.id, text(i.name))}<Button variant="quiet" className="min-h-11 px-3 text-sm" aria-label={`${t.edit}: ${text(i.name)}`} onClick={() => setItem({ item: i, categoryId: c.id })}>{t.edit}</Button></span>}
            </li>))}</ul>
        </section>))}</>}</Loaded>
      {category && <CategoryForm category={category === 'new' ? null : category} onClose={() => setCategory(null)} />}
      {item && menu.data && <ItemForm {...item} categories={menu.data} onClose={() => setItem(null)} />}
    </Page>
  );
}

function CategoryForm({ category, onClose }: { category: MenuCategory | null; onClose: () => void }) {
  const t = useTexts();
  const own = useOwnTexts();
  const queryClient = useQueryClient();
  const [name, setName] = useState<LocalizedText>(category?.name ?? { de: '', en: '' });
  const [visible, setVisible] = useState(category?.visible ?? true);
  const done = { onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['menu'] }); onClose(); } };
  const save = useMutation({ mutationFn: () => api(`/admin/categories${category ? `/${category.id}` : ''}`, { name, visible }), ...done });
  const remove = useMutation({ mutationFn: () => api(`/admin/categories/${category!.id}/delete`, {}), ...done });
  return (
    <Dialog title={category ? own.editCategory : own.newCategory} onClose={onClose}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={own.de} autoFocus required maxLength={80} value={name.de} onChange={(e) => setName({ ...name, de: e.target.value })} />
        <Field label={`${own.en} (${t.optional})`} maxLength={80} value={name.en} onChange={(e) => setName({ ...name, en: e.target.value })} />
        <div className="border-t border-rule"><Choice type="checkbox" label={own.visible} checked={visible} onChange={(e) => setVisible(e.target.checked)} /></div>
        <ErrorLine error={save.error ?? remove.error} />
        <div className="flex items-center justify-between"><Button type="submit" busy={save.isPending}>{t.save}</Button>{category && <RemoveButton busy={remove.isPending} onRemove={() => remove.mutate()} />}</div>
      </form>
    </Dialog>
  );
}
