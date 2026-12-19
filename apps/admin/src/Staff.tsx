import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { STAFF_ROLES, type AuditEntry, type StaffAccount, type StaffRole } from '@trishul/shared';
import { api, Button, Choice, createTexts, Dialog, Field, Select, useFormat } from '@trishul/ui';
import { use, useState } from 'react';
import { MemberContext } from './member.ts';
import { CELL, DataTable, ErrorLine, Loaded, Page } from './parts.tsx';
import { useTexts } from './texts.ts';

const de = {
  add: 'Konto anlegen', edit: 'Konto bearbeiten', role: 'Rolle', active: 'Kann sich anmelden', blocked: 'Gesperrt', head: ['Name', 'E-Mail', 'Rolle', ''], newPassword: 'Neues Passwort', passwordHint: 'Mindestens 10 Zeichen', self: 'Deine eigene Rolle kannst du nicht ändern.', log: 'Protokoll', logText: 'Wer was geändert hat, die letzten 200 Einträge.', logHead: ['Zeit', 'Wer', 'Was', 'Details'],
  roleHint: { owner: 'Darf alles', manager: 'Speisekarte, Erstattungen, Berichte', cashier: 'Bestellungen und Zahlungen', kitchen: 'Bestellungen zubereiten, ausverkauft melden' } as Record<StaffRole, string>,
  actions: { 'order.rejected': 'Bestellung abgelehnt', 'order.cancelled': 'Bestellung storniert', 'payment.taken': 'Zahlung erhalten', 'payment.refunded': 'Geld erstattet', 'item.created': 'Gericht hinzugefügt', 'item.changed': 'Gericht geändert', 'item.price_changed': 'Preis geändert', 'item.deleted': 'Gericht gelöscht', 'category.created': 'Kategorie angelegt', 'category.changed': 'Kategorie geändert', 'category.deleted': 'Kategorie gelöscht', 'settings.changed': 'Einstellungen geändert', 'ordering.paused': 'Annahme pausiert', 'ordering.resumed': 'Annahme fortgesetzt', 'staff.created': 'Konto angelegt', 'staff.changed': 'Konto geändert', 'message.changed': 'Nachrichtentext geändert', 'restaurant.created': 'Restaurant angelegt' } as Record<string, string>,
};
const en: typeof de = {
  add: 'Add account', edit: 'Edit account', role: 'Role', active: 'Can log in', blocked: 'Blocked', head: ['Name', 'Email', 'Role', ''], newPassword: 'New password', passwordHint: 'At least 10 characters', self: 'You cannot change your own role.', log: 'Activity log', logText: 'Who changed what, the latest 200 entries.', logHead: ['Time', 'Who', 'What', 'Details'],
  roleHint: { owner: 'Can do everything', manager: 'Menu, refunds, reports', cashier: 'Orders and payments', kitchen: 'Prepare orders, mark sold out' },
  actions: { 'order.rejected': 'Order rejected', 'order.cancelled': 'Order cancelled', 'payment.taken': 'Payment received', 'payment.refunded': 'Money refunded', 'item.created': 'Dish added', 'item.changed': 'Dish changed', 'item.price_changed': 'Price changed', 'item.deleted': 'Dish deleted', 'category.created': 'Category added', 'category.changed': 'Category changed', 'category.deleted': 'Category deleted', 'settings.changed': 'Settings changed', 'ordering.paused': 'Ordering paused', 'ordering.resumed': 'Ordering resumed', 'staff.created': 'Account added', 'staff.changed': 'Account changed', 'message.changed': 'Message text changed', 'restaurant.created': 'Restaurant created' },
};
const useOwnTexts = createTexts({ de, en });

export function Staff() {
  const t = useTexts();
  const own = useOwnTexts();
  const { money, dayTime } = useFormat();
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api<StaffAccount[]>('/admin/staff') });
  const log = useQuery({ queryKey: ['audit'], queryFn: () => api<AuditEntry[]>('/admin/audit') });
  const [open, setOpen] = useState<StaffAccount | 'new' | null>(null);
  const detail = (d: Record<string, unknown>) => {
    const cents = (key: string) => typeof d[key] === 'number' ? money(d[key]) : null;
    return [d.number, d.name, d.fromCents !== undefined ? `${cents('fromCents')} → ${cents('toCents')}` : cents('amountCents') ?? cents('priceCents'), d.reason].filter(Boolean).join(', ');
  };
  return (
    <Page title={t.staff} actions={<Button onClick={() => setOpen('new')}>{own.add}</Button>}>
      <Loaded query={staff}>{(list) => <DataTable head={own.head}>{list.map((s) => <tr key={s.id} className={s.active ? '' : 'text-ink-soft'}><td className={`${CELL} font-semibold`}>{s.name}</td><td className={CELL}>{s.email}</td><td className={CELL}>{t.roles[s.role]}{!s.active && `, ${own.blocked}`}</td><td className={CELL}><button type="button" aria-label={`${t.edit}: ${s.name}`} className="min-h-8 font-semibold text-brand-ink underline underline-offset-4" onClick={() => setOpen(s)}>{t.edit}</button></td></tr>)}</DataTable>}</Loaded>
      <h2 className="mt-12 text-2xl">{own.log}</h2><p className="mt-1 mb-4 text-ink-soft">{own.logText}</p>
      <Loaded query={log}>{(list) => <DataTable head={own.logHead}>{list.map((e) => <tr key={e.id}><td className={`${CELL} whitespace-nowrap tabular-nums`}>{dayTime(e.at)}</td><td className={CELL}>{e.staffName ?? '–'}</td><td className={CELL}>{own.actions[e.action] ?? e.action}</td><td className={`${CELL} text-ink-soft`}>{detail(e.details)}</td></tr>)}</DataTable>}</Loaded>
      {open && <AccountForm account={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function AccountForm({ account, onClose }: { account: StaffAccount | null; onClose: () => void }) {
  const t = useTexts();
  const own = useOwnTexts();
  const me = use(MemberContext)!;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState({ name: account?.name ?? '', email: account?.email ?? '', role: account?.role ?? ('cashier' as StaffRole), active: account?.active ?? true, password: '' });
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });
  const self = account?.email === me.email;
  const save = useMutation({
    mutationFn: () => account ? api(`/admin/staff/${account.id}`, { name: draft.name, role: draft.role, active: draft.active, ...(draft.password && { password: draft.password }) }) : api('/admin/staff', { name: draft.name, email: draft.email, role: draft.role, password: draft.password }),
    onSuccess: () => { for (const key of ['staff', 'audit', 'me']) void queryClient.invalidateQueries({ queryKey: [key] }); onClose(); },
  });
  return (
    <Dialog title={account ? own.edit : own.add} onClose={onClose}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={t.name} required maxLength={80} autoComplete="off" value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        {!account && <Field label={t.email} type="email" required maxLength={254} autoComplete="off" value={draft.email} onChange={(e) => set({ email: e.target.value })} />}
        <div><Select label={own.role} value={draft.role} disabled={self} onChange={(e) => set({ role: e.target.value as StaffRole })}>{STAFF_ROLES.map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}</Select><p className="mt-2 text-sm text-ink-soft">{self ? own.self : own.roleHint[draft.role]}</p></div>
        <Field label={account ? `${own.newPassword} (${t.optional})` : t.password} type="password" autoComplete="new-password" hint={own.passwordHint} required={!account} minLength={10} maxLength={200} value={draft.password} onChange={(e) => set({ password: e.target.value })} />
        {account && !self && <div className="border-t border-rule"><Choice type="checkbox" label={own.active} checked={draft.active} onChange={(e) => set({ active: e.target.checked })} /></div>}
        <ErrorLine error={save.error} />
        <Button type="submit" className="justify-self-start" busy={save.isPending}>{t.save}</Button>
      </form>
    </Dialog>
  );
}
