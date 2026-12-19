import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ACTIVE_STATUSES, paymentState, type OrderStatus, type StaffOrder } from '@trishul/shared';
import { api, Button, createTexts, useFormat, useOrderTexts } from '@trishul/ui';
import { useEffect, useRef, useState } from 'react';
import { useCan } from './member.ts';
import { NewOrder } from './NewOrder.tsx';
import { OrderDialog } from './OrderDialog.tsx';
import { ErrorLine, Loaded, Page } from './parts.tsx';
import { settingsQuery } from './queries.ts';
import { useTexts } from './texts.ts';

const useOwnTexts = createTexts({
  de: { newOrder: 'Bestellung aufnehmen', soundOn: 'Ton ist an', soundOff: 'Ton einschalten', pause: 'Annahme pausieren', resume: 'Annahme fortsetzen', paused: 'Gäste können gerade nicht bestellen.', none: 'Keine', minutes: (n: number) => `${n} Min.`, accept: (n: number) => `Annehmen, ${n} Min.`, next: { accepted: 'Zubereitung starten', preparing: 'Fertig melden', ready: 'Abschließen' }, due: (t: string) => `bis ${t} Uhr`, late: (t: string) => `überfällig seit ${t} Uhr`, pay: 'Bezahlung offen' },
  en: { newOrder: 'Take an order', soundOn: 'Sound is on', soundOff: 'Turn sound on', pause: 'Pause ordering', resume: 'Resume ordering', paused: 'Guests cannot order right now.', none: 'None', minutes: (n: number) => `${n} min`, accept: (n: number) => `Accept, ${n} min`, next: { accepted: 'Start preparing', preparing: 'Mark ready', ready: 'Complete' }, due: (t: string) => `due ${t}`, late: (t: string) => `overdue since ${t}`, pay: 'Payment open' },
});
const NEXT = { accepted: 'preparing', preparing: 'ready', ready: 'completed' } as const;

/** Two short tones for each new order. Browsers allow sound only after a click, hence the button. */
function useChime(orders: StaffOrder[] | undefined) {
  const audio = useRef<AudioContext | null>(null);
  const known = useRef<Set<string> | null>(null);
  const [on, setOn] = useState(false);
  const play = () => {
    const ctx = audio.current;
    if (!ctx) return;
    [[880, 0], [1175, 0.18]].forEach(([frequency, delay]) => {
      const tone = ctx.createOscillator(); const volume = ctx.createGain();
      tone.frequency.value = frequency!;
      volume.gain.setValueAtTime(0.25, ctx.currentTime + delay!);
      volume.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay! + 0.5);
      tone.connect(volume).connect(ctx.destination);
      tone.start(ctx.currentTime + delay!); tone.stop(ctx.currentTime + delay! + 0.5);
    });
  };
  useEffect(() => {
    if (!orders) return;
    const fresh = orders.filter((o) => o.status === 'placed').map((o) => o.id);
    if (on && known.current && fresh.some((id) => !known.current!.has(id))) play();
    known.current = new Set([...(known.current ?? []), ...fresh]);
  }, [orders, on]);
  useEffect(() => () => void audio.current?.close(), []);
  return { on, toggle: () => { if (!on) { audio.current ??= new AudioContext(); void audio.current.resume(); play(); } setOn(!on); } };
}

export function Orders() {
  const t = useTexts();
  const own = useOwnTexts();
  const labels = useOrderTexts();
  const can = useCan();
  const queryClient = useQueryClient();
  const active = useQuery({ queryKey: ['active'], queryFn: () => api<StaffOrder[]>('/admin/orders/active'), refetchInterval: 15_000 });
  const settings = useQuery(settingsQuery);
  const [openId, setOpenId] = useState<string | null>(null);
  const [taking, setTaking] = useState(false);
  const chime = useChime(active.data);
  const pause = useMutation({ mutationFn: (paused: boolean) => api('/admin/settings/pause', { paused }), onSettled: () => queryClient.invalidateQueries({ queryKey: ['settings'] }) });
  // Repaints once a minute, so waiting times stay right.
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const paused = settings.data?.orderingPaused ?? false;

  return (
    <Page title={t.orders} actions={<>
      <Button variant="quiet" aria-pressed={chime.on} onClick={chime.toggle}>{chime.on ? own.soundOn : own.soundOff}</Button>
      {can('orders.manage') && <Button variant="quiet" busy={pause.isPending} onClick={() => pause.mutate(!paused)}>{paused ? own.resume : own.pause}</Button>}
      {can('orders.manage') && <Button onClick={() => setTaking(true)}>{own.newOrder}</Button>}
    </>}>
      {paused && <p role="status" className="mb-5 rounded-control bg-tint px-4 py-3 font-semibold">{own.paused}</p>}
      <ErrorLine error={pause.error} />
      <Loaded query={active}>{(orders) => (
        <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
          {ACTIVE_STATUSES.map((status) => {
            // Oldest first: the one waiting longest is next.
            const list = orders.filter((o) => o.status === status).reverse();
            return (
              <section key={status} aria-label={labels.status[status]}>
                <h2 className="flex items-baseline justify-between border-b-2 border-brand-ink pb-2 font-sans text-lg font-semibold"><span>{labels.status[status]}</span><span className="tabular-nums">{list.length}</span></h2>
                {!list.length && <p className="py-4 text-ink-soft">{own.none}</p>}
                <ul>{list.map((order) => <Ticket key={order.id} order={order} now={now} minutes={settings.data?.prepMinutes ?? 20} onOpen={() => setOpenId(order.id)} />)}</ul>
              </section>
            );
          })}
        </div>
      )}</Loaded>
      {openId && <OrderDialog id={openId} onClose={() => setOpenId(null)} />}
      {taking && <NewOrder onClose={() => setTaking(false)} />}
    </Page>
  );
}

function Ticket({ order, now, minutes, onOpen }: { order: StaffOrder; now: number; minutes: number; onOpen: () => void }) {
  const t = useTexts();
  const own = useOwnTexts();
  const can = useCan();
  const { text, time } = useFormat();
  const queryClient = useQueryClient();
  const move = useMutation({
    mutationFn: (body: { status: OrderStatus; minutes?: number }) => api(`/admin/orders/${order.id}/status`, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['active'] }),
  });
  const waiting = Math.max(0, Math.floor((now - Date.parse(order.createdAt)) / 60_000));
  const late = order.readyAt && order.status !== 'ready' && Date.parse(order.readyAt) < now;
  const unpaid = paymentState(order) === 'unpaid' && order.totalCents > 0;
  const status = order.status as keyof typeof NEXT | 'placed';
  return (
    <li className="border-b border-rule py-4">
      <button type="button" onClick={onOpen} className="-mx-2 block w-[calc(100%+1rem)] rounded-control px-2 pb-2 text-left hover:bg-tint">
        <span className="flex items-baseline justify-between gap-3"><span className="text-xl font-semibold tabular-nums">{order.number}</span>
          <span className={`text-sm tabular-nums ${late ? 'font-semibold text-danger' : 'text-ink-soft'}`}>{order.readyAt && order.status !== 'ready' ? (late ? own.late : own.due)(time(order.readyAt)) : own.minutes(waiting)}</span></span>
        <span className="block font-semibold break-words">{[order.tableName ? t.table(order.tableName) : t.pickup, order.guestName].filter(Boolean).join(', ')}</span>
        <span className="mt-2 block">{order.lines.map((l) => (
          <span key={l.id} className="mt-1 grid grid-cols-[1.75rem_1fr]"><span className="tabular-nums">{l.quantity}×</span><span className="min-w-0 break-words">{text(l.name)}
            {l.options.length > 0 && <span className="block text-sm text-ink-soft">{l.options.map((o) => text(o.name)).join(', ')}</span>}
            {l.note && <span className="block text-sm font-semibold">{l.note}</span>}</span></span>
        ))}</span>
        {order.note && <span className="mt-2 block rounded-control bg-tint px-2.5 py-1.5 font-semibold break-words">{order.note}</span>}
        {unpaid && <span className="mt-2 block text-sm text-ink-soft">{own.pay}</span>}
      </button>
      <ErrorLine error={move.error} />
      {/* An unpaid order is settled in its details first. */}
      {status === 'placed' ? <Button className="mt-1 w-full px-2" busy={move.isPending} onClick={() => move.mutate({ status: 'accepted', minutes })}>{own.accept(minutes)}</Button>
        : status === 'ready' && unpaid ? (can('payments.take') ? <Button className="mt-1 w-full px-2" onClick={onOpen}>{own.pay}</Button> : null)
        : <Button className="mt-1 w-full px-2" busy={move.isPending} onClick={() => move.mutate({ status: NEXT[status] })}>{own.next[status]}</Button>}
    </li>
  );
}
