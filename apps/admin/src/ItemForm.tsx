import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ADDITIVES, ALLERGENS, TAGS, VAT_RATES, type LocalizedText, type MenuCategory, type MenuItem } from '@trishul/shared';
import { api, ApiFailure, Button, Choice, createTexts, Dialog, Field, Select, TextArea, useFoodTexts, useFormat } from '@trishul/ui';
import { useState, type ReactNode } from 'react';
import { ErrorLine, RemoveButton, toCents, toPrice } from './parts.tsx';
import { useTexts } from './texts.ts';

const de = {
  create: 'Gericht hinzufügen', edit: 'Gericht bearbeiten', nameDe: 'Name auf Deutsch', nameEn: 'Name auf Englisch', textDe: 'Beschreibung auf Deutsch', textEn: 'Beschreibung auf Englisch',
  category: 'Kategorie', price: 'Preis mit MwSt.', vat: 'MwSt.', vatHint: 'Frag im Zweifel deine Steuerberatung.', deposit: 'Pfand', photo: 'Foto', upload: 'Foto auswählen', uploading: 'Wird hochgeladen', dropPhoto: 'Foto entfernen',
  tags: 'Ernährung', allergens: 'Allergene', additives: 'Zusatzstoffe', groups: 'Auswahl und Extras', groupsHint: 'Zum Beispiel eine Beilage oder eine Größe.', addGroup: 'Auswahl hinzufügen', groupName: 'Was wird gewählt?', min: 'Mindestens', max: 'Höchstens', option: 'Möglichkeit', extra: 'Aufpreis', addOption: 'Weitere Möglichkeit', removeGroup: 'Auswahl entfernen', badPrice: 'Schreib den Preis so: 12,50', check: 'Prüfe die rot markierten Felder.', checkGroup: 'Jede Auswahl braucht einen Namen, mindestens eine Möglichkeit und passende Grenzen.', de: 'Deutsch', en: 'Englisch',
};
const en: typeof de = {
  create: 'Add a dish', edit: 'Edit dish', nameDe: 'Name in German', nameEn: 'Name in English', textDe: 'Description in German', textEn: 'Description in English',
  category: 'Category', price: 'Price including VAT', vat: 'VAT', vatHint: 'If unsure, ask your tax adviser.', deposit: 'Deposit', photo: 'Photo', upload: 'Choose a photo', uploading: 'Uploading', dropPhoto: 'Remove photo',
  tags: 'Diet', allergens: 'Allergens', additives: 'Additives', groups: 'Choices and extras', groupsHint: 'For example a side dish or a size.', addGroup: 'Add a choice', groupName: 'What is being chosen?', min: 'At least', max: 'At most', option: 'Option', extra: 'Extra charge', addOption: 'Another option', removeGroup: 'Remove choice', badPrice: 'Write the price like this: 12.50', check: 'Check the fields marked in red.', checkGroup: 'Each choice needs a name, at least one option and matching limits.', de: 'German', en: 'English',
};
const useOwnTexts = createTexts({ de, en });

interface DraftOption { id: string; name: LocalizedText; price: string }
interface DraftGroup { id: string; name: LocalizedText; min: number; max: number; options: DraftOption[] }
const emptyText = (): LocalizedText => ({ de: '', en: '' });
const newOption = (): DraftOption => ({ id: crypto.randomUUID(), name: emptyText(), price: '0' });

/** Phones take huge photos; a menu needs about 1200 pixels. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => { throw new ApiFailure('invalid_photo'); });
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new ApiFailure('invalid_photo')), 'image/jpeg', 0.82));
}
export async function uploadPhoto(file: File): Promise<{ id: string; url: string }> {
  const blob = await shrink(file);
  const response = await fetch('/api/admin/photos', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob }).catch(() => { throw new ApiFailure('offline'); });
  if (!response.ok) throw new ApiFailure(response.status === 400 ? 'invalid_photo' : 'server_error');
  return response.json();
}

export function PhotoField({ label, url, onChange }: { label: string; url: string | null; onChange: (photo: { id: string; url: string } | null) => void }) {
  const own = useOwnTexts();
  const upload = useMutation({ mutationFn: uploadPhoto, onSuccess: onChange });
  return (
    <div>
      <p className="font-semibold">{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        {url && <img src={url} alt="" className="h-20 max-w-32 rounded-control object-cover" />}
        <label className="inline-flex min-h-12 cursor-pointer items-center rounded-control border border-field bg-white px-5 font-semibold focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-brand-ink hover:border-ink">
          {upload.isPending ? own.uploading : own.upload}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={upload.isPending} onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ''; }} />
        </label>
        {url && <Button variant="quiet" onClick={() => onChange(null)}>{own.dropPhoto}</Button>}
      </div>
      <ErrorLine error={upload.error} />
    </div>
  );
}

export function ItemForm({ item, categoryId, categories, onClose }: { item: MenuItem | null; categoryId: string; categories: MenuCategory[]; onClose: () => void }) {
  const t = useTexts();
  const own = useOwnTexts();
  const food = useFoodTexts();
  const { text } = useFormat();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(() => ({
    categoryId, name: item?.name ?? emptyText(), description: item?.description ?? emptyText(), price: item ? toPrice(item.priceCents) : '', vatRate: item?.vatRate ?? 7,
    deposit: toPrice(item?.depositCents ?? 0), allergens: item?.allergens ?? [], additives: item?.additives ?? [], tags: item?.tags ?? [], photoUrl: item?.photoUrl ?? null,
    groups: (item?.optionGroups ?? []).map((g): DraftGroup => ({ ...g, options: g.options.map((o) => ({ id: o.id, name: o.name, price: toPrice(o.priceCents) })) })),
  }));
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setGroup = (id: string, patch: Partial<DraftGroup>) => setDraft((d) => ({ ...d, groups: d.groups.map((g) => g.id === id ? { ...g, ...patch } : g) }));

  const groupsOk = draft.groups.every((g) => g.name.de.trim() && g.options.length && g.min <= g.max && g.max >= 1 && g.min <= g.options.length && g.options.every((o) => o.name.de.trim() && toCents(o.price) !== null));
  const valid = draft.name.de.trim() && toCents(draft.price) !== null && toCents(draft.deposit) !== null && groupsOk;
  const done = { onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['menu'] }); onClose(); } };
  const save = useMutation({
    mutationFn: () => api(`/admin/items${item ? `/${item.id}` : ''}`, {
      categoryId: draft.categoryId, name: draft.name, description: draft.description, priceCents: toCents(draft.price), vatRate: draft.vatRate, depositCents: toCents(draft.deposit),
      allergens: draft.allergens, additives: draft.additives, tags: draft.tags, photoId: draft.photoUrl?.split('/').pop() ?? null, available: item?.available ?? true,
      optionGroups: draft.groups.map((g) => ({ ...g, options: g.options.map((o) => ({ id: o.id, name: o.name, priceCents: toCents(o.price) })) })),
    }), ...done,
  });
  const remove = useMutation({ mutationFn: () => api(`/admin/items/${item!.id}/delete`, {}), ...done });
  const checks = <T extends string>(title: string, all: readonly T[], chosen: T[], names: Record<T, string>, onChange: (next: T[]) => void): ReactNode => (
    <fieldset><legend className="font-semibold">{title}</legend><div className="mt-1 grid grid-cols-2 gap-x-6 sm:grid-cols-3">{all.map((x) => <Choice key={x} type="checkbox" label={names[x]} checked={chosen.includes(x)} onChange={(e) => onChange(e.target.checked ? [...chosen, x] : chosen.filter((y) => y !== x))} />)}</div></fieldset>);
  const priceError = (value: string) => tried && toCents(value) === null ? own.badPrice : undefined;
  const missing = (value: string) => tried && !value.trim() ? own.check : undefined;

  return (
    <Dialog wide title={item ? own.edit : own.create} onClose={onClose} footer={<>
      {tried && !valid && <p role="alert" className="mb-3 font-semibold text-danger">{groupsOk ? own.check : own.checkGroup}</p>}
      <ErrorLine error={save.error ?? remove.error} />
      <div className="flex items-center justify-between"><Button busy={save.isPending} onClick={() => { setTried(true); if (valid) save.mutate(); }}>{t.save}</Button>{item && <RemoveButton busy={remove.isPending} onRemove={() => remove.mutate()} />}</div></>}>
      <div className="grid gap-7">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={own.nameDe} maxLength={120} value={draft.name.de} onChange={(e) => set({ name: { ...draft.name, de: e.target.value } })} error={missing(draft.name.de)} />
          <Field label={`${own.nameEn} (${t.optional})`} maxLength={120} value={draft.name.en} onChange={(e) => set({ name: { ...draft.name, en: e.target.value } })} />
          <TextArea label={`${own.textDe} (${t.optional})`} maxLength={600} value={draft.description.de} onChange={(e) => set({ description: { ...draft.description, de: e.target.value } })} />
          <TextArea label={`${own.textEn} (${t.optional})`} maxLength={600} value={draft.description.en} onChange={(e) => set({ description: { ...draft.description, en: e.target.value } })} />
        </div>
        <div className="grid gap-5 sm:grid-cols-4">
          <Field label={own.price} inputMode="decimal" value={draft.price} onChange={(e) => set({ price: e.target.value })} error={priceError(draft.price)} />
          <Select label={own.vat} value={draft.vatRate} title={own.vatHint} onChange={(e) => set({ vatRate: Number(e.target.value) })}>{VAT_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}</Select>
          <Field label={own.deposit} inputMode="decimal" value={draft.deposit} onChange={(e) => set({ deposit: e.target.value })} error={priceError(draft.deposit)} />
          <Select label={own.category} value={draft.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{text(c.name)}</option>)}</Select>
        </div>
        <p className="-mt-4 text-sm text-ink-soft">{own.vatHint}</p>
        <PhotoField label={own.photo} url={draft.photoUrl} onChange={(photo) => set({ photoUrl: photo?.url ?? null })} />
        {checks(own.tags, TAGS, draft.tags, food.tags, (tags) => set({ tags }))}
        {checks(own.allergens, ALLERGENS, draft.allergens, food.allergens, (allergens) => set({ allergens }))}
        {checks(own.additives, ADDITIVES, draft.additives, food.additives, (additives) => set({ additives }))}
        <section>
          <h3 className="font-semibold">{own.groups}</h3><p className="text-sm text-ink-soft">{own.groupsHint}</p>
          {draft.groups.map((g) => (
            <fieldset key={g.id} className="mt-4 border-t border-rule pt-4">
              <legend className="sr-only">{g.name.de || own.groups}</legend>
              <div className="grid gap-4 sm:grid-cols-[1fr_1fr_6rem_6rem]">
                <Field label={`${own.groupName} ${own.de}`} maxLength={80} value={g.name.de} onChange={(e) => setGroup(g.id, { name: { ...g.name, de: e.target.value } })} error={missing(g.name.de)} />
                <Field label={`${own.groupName} ${own.en}`} maxLength={80} value={g.name.en} onChange={(e) => setGroup(g.id, { name: { ...g.name, en: e.target.value } })} />
                <Field label={own.min} type="number" min={0} max={20} value={g.min} onChange={(e) => setGroup(g.id, { min: Number(e.target.value) })} />
                <Field label={own.max} type="number" min={1} max={20} value={g.max} onChange={(e) => setGroup(g.id, { max: Number(e.target.value) })} />
              </div>
              {g.options.map((o, i) => {
                const setOption = (patch: Partial<DraftOption>) => setGroup(g.id, { options: g.options.map((x) => x.id === o.id ? { ...x, ...patch } : x) });
                return <div key={o.id} className="mt-3 grid items-end gap-4 sm:grid-cols-[1fr_1fr_6rem_6rem]">
                  <Field label={`${own.option} ${i + 1}, ${own.de}`} maxLength={80} value={o.name.de} onChange={(e) => setOption({ name: { ...o.name, de: e.target.value } })} />
                  <Field label={`${own.option} ${i + 1}, ${own.en}`} maxLength={80} value={o.name.en} onChange={(e) => setOption({ name: { ...o.name, en: e.target.value } })} />
                  <Field label={own.extra} inputMode="decimal" value={o.price} onChange={(e) => setOption({ price: e.target.value })} />
                  <Button variant="quiet" className="px-0 text-sm" disabled={g.options.length === 1} onClick={() => setGroup(g.id, { options: g.options.filter((x) => x.id !== o.id) })}>{t.remove}</Button>
                </div>;
              })}
              <div className="mt-2 -ml-5 flex"><Button variant="quiet" onClick={() => setGroup(g.id, { options: [...g.options, newOption()] })}>{own.addOption}</Button><Button variant="quiet" onClick={() => set({ groups: draft.groups.filter((x) => x.id !== g.id) })}>{own.removeGroup}</Button></div>
            </fieldset>))}
          <Button variant="outline" className="mt-4" onClick={() => set({ groups: [...draft.groups, { id: crypto.randomUUID(), name: emptyText(), min: 1, max: 1, options: [newOption(), newOption()] }] })}>{own.addGroup}</Button>
        </section>
      </div>
    </Dialog>
  );
}
