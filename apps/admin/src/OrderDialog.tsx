import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isFinished, lineTotal, paymentState, vatParts, type PaymentMethod, type StaffOrder } from '@trishul/shared';
import { api, Button, createTexts, Dialog, Field, useFormat, useOrderTexts, useRestaurant } from '@trishul/ui';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useCan } from './member.ts';
import { ErrorLine, Loaded, toCents, toPrice } from './parts.tsx';
import { settingsQuery } from './queries.ts';
import { useTexts } from './texts.ts';

const de = {
  order: (n: number) => `Bestellung ${n}`, accept: 'Annehmen', readyIn: 'Fertig in', minutes: 'Min.', next: { accepted: 'Zubereitung starten', preparing: 'Fertig melden', ready: 'Abschließen' },
  reject: 'Ablehnen', cancelOrder: 'Stornieren', reason: 'Grund', reasonHint: 'Der Gast bekommt diesen Text.', reasonMissing: 'Gib einen Grund an.', paidBack: 'Bezahltes Geld wird erstattet.',
  payment: 'Bezahlung', cash: 'Bar erhalten', card: 'Karte erhalten', refund: 'Erstatten', amount: 'Betrag in Euro', badAmount: 'Gib einen Betrag ein, zum Beispiel 4,50.', refunds: 'Erstattungen',
  payMethod: { cash: 'Bar', card: 'Karte', online: 'Online' } as Record<PaymentMethod, string>, total: 'Summe', vat: (r: number) => `enthält ${r} % MwSt.`, deposit: 'Pfand', course: 'Verlauf', byStaff: 'Vom Team aufgenommen', print: 'Bon drucken', noInvoice: 'Küchenbon. Keine Rechnung.',
};
const en: typeof de = {
  order: (n) => `Order ${n}`, accept: 'Accept', readyIn: 'Ready in', minutes: 'min', next: { accepted: 'Start preparing', preparing: 'Mark ready', ready: 'Complete' },
  reject: 'Reject', cancelOrder: 'Cancel order', reason: 'Reason', reasonHint: 'The guest receives this text.', reasonMissing: 'Enter a reason.', paidBack: 'Money already paid is refunded.',
  payment: 'Payment', cash: 'Cash received', card: 'Card received', refund: 'Refund', amount: 'Amount in euros', badAmount: 'Enter an amount, for example 4.50.', refunds: 'Refunds',
  payMethod: { cash: 'Cash', card: 'Card', online: 'Online' }, total: 'Total', vat: (r) => `includes ${r}% VAT`, deposit: 'Deposit', course: 'History', byStaff: 'Taken by staff', print: 'Print ticket', noInvoice: 'Kitchen ticket. Not an invoice.',
};
const useOwnTexts = createTexts({ de, en });
const NEXT = { accepted: 'preparing', preparing: 'ready', ready: 'completed' } as const;

export function OrderDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const own = useOwnTexts();
  const query = useQuery({ queryKey: ['active', id], queryFn: () => api<StaffOrder>(`/admin/orders/${id}`) });
  return <Dialog wide title={query.data ? own.order(query.data.number) : '…'} onClose={onClose}><Loaded query={query}>{(order) => <Details order={order} />}</Loaded></Dialog>;
}

function Details({ order }: { order: StaffOrder }) {
  const t = useTexts();
  const own = useOwnTexts();
  const labels = useOrderTexts();
  const can = useCan();
  const { text, money, time, dayTime } = useFormat();
  const queryClient = useQueryClient();
  const settings = useQuery(settingsQuery);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [form, setForm] = useState<'stop' | 'refund' | null>(null);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [tried, setTried] = useState(false);
  const act = useMutation({
    mutationFn: ([path, body]: [string, object]) => api<StaffOrder>(`/admin/orders/${order.id}/${path}`, body),
    onSuccess: (next) => { queryClient.setQueryData(['active', order.id], next); setForm(null); setReason(''); setTried(false); },
    onSettled: () => { for (const key of ['active', 'history']) void queryClient.invalidateQueries({ queryKey: [key] }); },
  });

  const { status } = order;
  const left = order.paidCents - order.refundedCents;
  const payment = paymentState(order);
  const unpaid = order.paidCents < order.totalCents;
  const ended = status === 'rejected' || status === 'cancelled';
  const suggested = settings.data?.prepMinutes ?? 20;
  const choices = [...new Set([10, 15, 20, 30, 45, 60, suggested])].sort((a, b) => a - b);
  const mayStop = can('orders.manage') && !isFinished(status) && (status === 'placed' || left <= 0 || can('payments.refund'));
  const stop = status === 'placed' ? 'rejected' : 'cancelled';
  const cents = toCents(amount);
  const open = (next: 'stop' | 'refund') => { setForm(form === next ? null : next); setTried(false); setReason(''); setAmount(toPrice(left)); act.reset(); };

  return (
    <div className="grid gap-x-10 gap-y-7 md:grid-cols-[1fr_15rem]">
      <div className="min-w-0">
        <p className="text-lg font-semibold break-words">{[order.tableName ? t.table(order.tableName) : t.pickup, order.guestName].filter(Boolean).join(', ')}</p>
        <p className="text-ink-soft">{order.phone ? <a className="underline underline-offset-4" href={`tel:${order.phone.replaceAll(' ', '')}`}>{order.phone}</a> : own.byStaff}</p>
        {order.note && <p className="mt-3 rounded-control bg-tint px-3 py-2 font-semibold break-words">{order.note}</p>}
        <ul className="mt-4 border-t border-rule">{order.lines.map((l) => (
          <li key={l.id} className="grid grid-cols-[2rem_1fr_auto] gap-x-2 border-b border-rule py-2.5">
            <span className="tabular-nums">{l.quantity}×</span>
            <span className="min-w-0 break-words"><span className="font-semibold">{text(l.name)}</span>
              {l.options.length > 0 && <span className="block text-sm text-ink-soft">{l.options.map((o) => text(o.name)).join(', ')}</span>}
              {l.depositCents > 0 && <span className="block text-sm text-ink-soft">{own.deposit} {money(l.depositCents)}</span>}
              {l.note && <span className="block text-sm font-semibold">{l.note}</span>}</span>
            <span className="tabular-nums">{money(lineTotal(l))}</span>
          </li>))}</ul>
        <p className="mt-3 flex justify-between text-lg font-semibold"><span>{own.total}</span><span className="tabular-nums">{money(order.totalCents)}</span></p>
        {vatParts(order.lines).map((v) => <p key={v.rate} className="flex justify-between text-sm text-ink-soft"><span>{own.vat(v.rate)}</span><span className="tabular-nums">{money(v.vatCents)}</span></p>)}
        {ended && order.reason && <p className="mt-4">{own.reason}: <strong>{order.reason}</strong></p>}
      </div>

      <div className="grid content-start gap-6">
        <section aria-label={labels.status[status]}>
          <p className="text-xl font-semibold">{labels.status[status]}</p>
          {order.readyAt && !isFinished(status) && <p className="text-ink-soft tabular-nums">{time(order.readyAt)}</p>}
          <div className="mt-3 grid gap-2">
            {status === 'placed' && <>
              <label className="flex items-center justify-between gap-3">{own.readyIn}
                <select className="min-h-11 rounded-control border border-field bg-white px-2" value={minutes ?? suggested} onChange={(e) => setMinutes(Number(e.target.value))}>{choices.map((m) => <option key={m} value={m}>{m} {own.minutes}</option>)}</select></label>
              <Button busy={act.isPending} onClick={() => act.mutate(['status', { status: 'accepted', minutes: minutes ?? suggested }])}>{own.accept}</Button>
            </>}
            {(status === 'accepted' || status === 'preparing' || status === 'ready') && <Button busy={act.isPending} disabled={status === 'ready' && unpaid} onClick={() => act.mutate(['status', { status: NEXT[status] }])}>{own.next[status]}</Button>}
          </div>
        </section>

        <section aria-label={own.payment}>
          <p className="font-semibold">{own.payment}: {labels.payment[payment]}</p>
          {order.payments.map((p) => <p key={p.id} className="text-sm text-ink-soft">{own.payMethod[p.method]}, {money(p.amountCents)}, {time(p.at)}</p>)}
          {order.refunds.map((r) => <p key={r.id} className="text-sm text-ink-soft">− {money(r.amountCents)}, {time(r.at)}: {r.reason}</p>)}
          {unpaid && !ended && can('payments.take') && <div className="mt-3 grid gap-2">
            <Button variant={status === 'ready' ? 'primary' : 'outline'} busy={act.isPending} onClick={() => act.mutate(['payment', { method: 'cash' }])}>{own.cash}</Button>
            <Button variant={status === 'ready' ? 'primary' : 'outline'} busy={act.isPending} onClick={() => act.mutate(['payment', { method: 'card' }])}>{own.card}</Button>
          </div>}
          {left > 0 && !ended && can('payments.refund') && <Button variant="quiet" className="-ml-5 min-h-11" aria-expanded={form === 'refund'} onClick={() => open('refund')}>{own.refund}</Button>}
        </section>

        {form && <form noValidate className="grid gap-4 border-t border-rule pt-4" onSubmit={(e) => {
          e.preventDefault(); setTried(true);
          if (!reason.trim()) return;
          if (form === 'stop') act.mutate(['status', { status: stop, reason }]);
          else if (cents) act.mutate(['refund', { amountCents: cents, reason }]);
        }}>
          {form === 'refund' && <Field label={own.amount} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={tried && !cents ? own.badAmount : undefined} />}
          <Field label={own.reason} hint={form === 'stop' ? `${own.reasonHint}${left > 0 ? ` ${own.paidBack}` : ''}` : undefined} autoFocus maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={tried && !reason.trim() ? own.reasonMissing : undefined} />
          <Button type="submit" busy={act.isPending}>{form === 'refund' ? own.refund : status === 'placed' ? own.reject : own.cancelOrder}</Button>
        </form>}
        <ErrorLine error={act.error} />
        <div className="-ml-5 flex flex-col items-start">
          {mayStop && <Button variant="quiet" className="min-h-11" aria-expanded={form === 'stop'} onClick={() => open('stop')}>{status === 'placed' ? own.reject : own.cancelOrder}</Button>}
          <Button variant="quiet" className="min-h-11" onClick={() => window.print()}>{own.print}</Button>
        </div>
        <section aria-label={own.course} className="text-sm text-ink-soft">{order.events.map((e) => <p key={e.status} className="flex justify-between gap-3"><span>{labels.status[e.status]}</span><span className="tabular-nums">{dayTime(e.at)}</span></p>)}</section>
      </div>
      <PrintTicket order={order} />
    </div>
  );
}

/** Only visible on paper: sized for an 80 mm printer. */
function PrintTicket({ order }: { order: StaffOrder }) {
  const t = useTexts();
  const own = useOwnTexts();
  const restaurant = useRestaurant();
  const { text, dayTime } = useFormat();
  return createPortal(
    <div className="paper" style={{ width: '72mm' }}>
      <p>{restaurant.name}</p>
      <p style={{ fontSize: '28pt', fontWeight: 700 }}>{order.number}</p>
      <p style={{ fontSize: '14pt', fontWeight: 700 }}>{[order.tableName ? t.table(order.tableName) : t.pickup, order.guestName].filter(Boolean).join(', ')}</p>
      <p>{dayTime(order.createdAt)}</p>
      <hr />
      {order.lines.map((l) => <div key={l.id} style={{ margin: '3mm 0', fontSize: '13pt' }}><strong>{l.quantity}× {text(l.name)}</strong>{l.options.map((o) => <div key={o.id}>+ {text(o.name)}</div>)}{l.note && <div><strong>! {l.note}</strong></div>}</div>)}
      {order.note && <><hr /><p style={{ fontSize: '13pt', fontWeight: 700 }}>{order.note}</p></>}
      <hr /><p>{own.noInvoice}</p>
    </div>, document.body);
}
