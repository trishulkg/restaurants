import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lineTotal, paymentState, vatParts, type Order, type OrderStatus } from '@trishul/shared';
import { api, Button, useErrorText, useFormat, useOrderTexts } from '@trishul/ui';
import { Navigate, useNavigate, useParams } from 'react-router';
import { meQuery } from './me.ts';
import { orderQuery } from './queries.ts';
import { useTexts } from './texts.ts';

const PATH: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'completed'];

export function OrderPage() {
  const t = useTexts();
  const labels = useOrderTexts();
  const errorText = useErrorText();
  const { text, money, time, dayTime } = useFormat();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  const query = useQuery({ ...orderQuery(id), enabled: !!me.data });
  const act = useMutation({
    mutationFn: ([path, body]: [string, object]) => api<Order>(`/guest/orders/${id}/${path}`, body),
    onSuccess: (order) => queryClient.setQueryData(['orders', id], order),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['orders'] }),
  });

  if (me.data === null) return <Navigate to="/login" replace />;
  const order = query.data;
  if (!order) return query.error
    ? <p role="alert" className="my-auto text-center font-semibold text-danger">{errorText(query.error)}</p>
    : <div aria-busy="true" className="grow" />;

  const stopped = order.status === 'rejected' || order.status === 'cancelled';
  const at = (status: OrderStatus) => order.events.find((e) => e.status === status)?.at;
  const payment = paymentState(order);

  return (
    <>
      <p className="text-ink-soft">{t.orderNo(order.number)}{order.tableName ? `, ${t.table(order.tableName)}` : `, ${t.pickup}`}</p>
      <div aria-live="polite">
        <h1 className="mt-1 text-4xl">{t.headline[order.status]}</h1>
        {order.status === 'placed' && <p className="mt-3 text-lg text-ink-soft">{t.waiting}</p>}
        {order.status === 'ready' && <p className="mt-3 text-lg">{order.type === 'pickup' ? t.readyPickup : t.readyTable}</p>}
        {order.readyAt && (order.status === 'accepted' || order.status === 'preparing') && <p className="mt-3 text-xl font-semibold">{t.readyAround(time(order.readyAt))}</p>}
        {stopped && order.reason && <p className="mt-3 text-lg">{t.reason}: {order.reason}</p>}
      </div>

      {order.status === 'awaiting_payment' ? (
        <section className="mt-7 border-t border-rule pt-6">
          <h2 className="text-2xl">{t.payTitle}</h2>
          <p className="mt-2 text-ink-soft">{t.payText}</p>
          <Button className="mt-5 w-full" busy={act.isPending} onClick={() => act.mutate(['demo-pay', { succeed: true }])}>{t.payNow(money(order.totalCents))}</Button>
          <Button variant="quiet" className="mt-1 w-full" busy={act.isPending} onClick={() => act.mutate(['demo-pay', { succeed: false }])}>{t.payFail}</Button>
        </section>
      ) : !stopped && (
        <ol className="mt-8">
          {PATH.map((status, i) => {
            const reached = at(status);
            const current = order.status === status;
            return (
              <li key={status} aria-current={current ? 'step' : undefined} className={`relative flex items-baseline gap-4 pb-5 last:pb-0 ${reached ? '' : 'text-ink-soft'}`}>
                {i < PATH.length - 1 && <span aria-hidden="true" className={`absolute top-3 bottom-[-0.75rem] left-[0.4375rem] w-0.5 ${at(PATH[i + 1]!) ? 'bg-brand-ink' : 'bg-rule'}`} />}
                <span aria-hidden="true" className={`relative size-4 shrink-0 translate-y-0.5 rounded-full border-2 ${reached ? 'border-brand-ink bg-brand-ink' : 'border-field bg-white'}`} />
                <span className={`grow ${current ? 'text-lg font-semibold' : ''}`}>{t.steps[status]}</span>
                {reached && <time className="text-sm tabular-nums text-ink-soft">{time(reached)}</time>}
              </li>
            );
          })}
        </ol>
      )}
      {act.error && <p role="alert" className="mt-5 font-semibold text-danger">{errorText(act.error)}</p>}

      <ul className="mt-8 border-t border-rule">
        {order.lines.map((line) => (
          <li key={line.id} className="flex items-baseline gap-3 border-b border-rule py-3">
            <span className="w-7 shrink-0 tabular-nums">{line.quantity}×</span>
            <span className="min-w-0 grow break-words"><span className="font-semibold">{text(line.name)}</span>
              {line.options.length > 0 && <span className="block text-ink-soft">{line.options.map((o) => text(o.name)).join(', ')}</span>}
              {line.note && <span className="block text-ink-soft">„{line.note}“</span>}</span>
            <span className="shrink-0 tabular-nums">{money(lineTotal(line))}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-baseline justify-between text-xl font-semibold"><span>{t.total}</span><span className="tabular-nums">{money(order.totalCents)}</span></p>
      {vatParts(order.lines).filter((v) => v.rate > 0).map((v) => <p key={v.rate} className="flex justify-between text-sm text-ink-soft"><span>{t.vat(v.rate)}</span><span className="tabular-nums">{money(v.vatCents)}</span></p>)}
      <p className="mt-3">{payment === 'unpaid' && !stopped && order.status !== 'awaiting_payment' ? t.payCounter : order.refundedCents > 0 ? t.refunded(money(order.refundedCents)) : payment === 'paid' ? labels.payment.paid : ''}</p>
      <p className="mt-1 text-sm text-ink-soft">{t.placedAt(dayTime(order.createdAt))}</p>

      {(order.status === 'placed' || order.status === 'awaiting_payment') && <Button variant="quiet" className="mt-4 -ml-5 self-start" busy={act.isPending} onClick={() => act.mutate(['cancel', {}])}>{t.cancel}</Button>}
      <Button variant="quiet" className="mt-2 -ml-5 self-start" onClick={() => navigate('/orders')}>{t.myOrders}</Button>
    </>
  );
}
