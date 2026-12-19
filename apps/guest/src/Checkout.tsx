import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { vatParts, type Order, type OrderType, type PaymentChoice } from '@trishul/shared';
import { api, ApiFailure, Button, Choice, Field, Stepper, TextArea, useErrorText, useFormat } from '@trishul/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useCart } from './cart.tsx';
import { meQuery } from './me.ts';
import { menuQuery } from './queries.ts';
import { useTexts } from './texts.ts';

export function Checkout() {
  const t = useTexts();
  const errorText = useErrorText();
  const { text, money } = useFormat();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const cart = useCart();
  const me = useQuery(meQuery);
  const menu = useQuery(menuQuery);
  const [type, setType] = useState<OrderType>(cart.seat ? 'dine_in' : 'pickup');
  const [payment, setPayment] = useState<PaymentChoice>('counter');
  const [name, setName] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const guestName = name ?? me.data?.name ?? '';
  const where = cart.seat ? type : 'pickup';

  const order = useMutation({
    mutationFn: () => api<Order>('/guest/orders', {
      key: cart.key, name: guestName, type: where, tableCode: cart.seat?.code ?? null, payment, note, totalCents: cart.totalCents,
      lines: cart.lines.map(({ itemId, quantity, optionIds, note: lineNote }) => ({ itemId, quantity, optionIds, note: lineNote })),
    }),
    onSuccess: (placed) => {
      queryClient.setQueryData(['orders', placed.id], placed);
      void queryClient.invalidateQueries({ queryKey: ['orders'], exact: true });
      cart.clear();
      void navigate(`/orders/${placed.id}`, { replace: true });
    },
    onError: (error) => {
      if (!(error instanceof ApiFailure)) return;
      if (['prices_changed', 'item_unavailable', 'closed'].includes(error.code)) void menu.refetch();
      if (error.code === 'not_logged_in') queryClient.setQueryData(meQuery.queryKey, null);
      if (error.code === 'table_not_found') cart.sitAt(null);
      // This key belongs to an order someone else already sent from this browser.
      if (error.code === 'order_changed') cart.renewKey();
    },
  });

  if (!cart.count) return (
    <div className="my-auto py-6 text-center">
      <h1 className="text-3xl">{t.empty}</h1><p className="mt-3 text-lg text-ink-soft">{t.emptyText}</p>
      <Button className="mt-6" onClick={() => navigate('/')}>{t.toMenu}</Button>
    </div>
  );
  if (!cart.loaded) return <div aria-busy="true" className="grow" />;

  const gone = cart.lines.some((l) => !l.item);
  const ordering = menu.data!.ordering;
  const stopped = !ordering.open ? t.closed : ordering.paused ? t.paused : null;
  const vat = vatParts(cart.lines.flatMap((l) => l.item ? [{ unitPriceCents: l.totalCents / l.quantity - l.item.depositCents, depositCents: l.item.depositCents, quantity: l.quantity, vatRate: l.item.vatRate }] : []));
  const submit = () => {
    if (!me.data) { void navigate('/login?next=cart'); return; }
    setTried(true);
    if (guestName.trim()) order.mutate();
  };

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <h1 className="text-3xl">{t.cart}</h1>
      <ul className="mt-4 border-t border-rule">
        {cart.lines.map((line) => (
          <li key={line.id} className="border-b border-rule py-4">
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-semibold break-words">{line.item ? text(line.item.name) : t.gone}</p>
              {line.item && <p className="shrink-0 tabular-nums">{money(line.totalCents)}</p>}
            </div>
            {line.options.length > 0 && <p className="text-ink-soft">{line.options.map((o) => text(o.name)).join(', ')}</p>}
            {line.item && line.item.depositCents > 0 && <p className="text-sm text-ink-soft">{t.deposit(money(line.item.depositCents))}</p>}
            {line.note && <p className="text-ink-soft break-words">„{line.note}“</p>}
            <div className="mt-2 flex items-center justify-between">
              {line.item ? <Stepper name={text(line.item.name)} value={line.quantity} onChange={(q) => cart.setQuantity(line.id, q)} /> : <span />}
              <Button variant="quiet" className="-mr-5 min-h-11 text-sm" onClick={() => cart.setQuantity(line.id, 0)}>{t.remove}</Button>
            </div>
          </li>
        ))}
      </ul>
      <Button variant="quiet" className="-ml-5" onClick={() => navigate('/')}>{t.addMore}</Button>

      {me.data && (
        <>
          <fieldset className="mt-6">
            <legend className="text-xl font-semibold">{t.how}</legend>
            <div className="mt-2 border-t border-rule">
              <Choice type="radio" name="type" label={cart.seat ? t.table(cart.seat.name) : t.dineIn} hint={cart.seat ? t.readyTable : t.scan} disabled={!cart.seat} checked={where === 'dine_in'} onChange={() => setType('dine_in')} />
              <Choice type="radio" name="type" label={t.pickup} hint={t.pickupHint} checked={where === 'pickup'} onChange={() => setType('pickup')} />
            </div>
          </fieldset>
          <fieldset className="mt-8">
            <legend className="text-xl font-semibold">{t.payment}</legend>
            <div className="mt-2 border-t border-rule">
              <Choice type="radio" name="payment" label={t.counter} hint={t.counterHint} checked={payment === 'counter'} onChange={() => setPayment('counter')} />
              {ordering.onlinePayment && <Choice type="radio" name="payment" label={t.online} hint={t.onlineHint} checked={payment === 'online'} onChange={() => setPayment('online')} />}
            </div>
          </fieldset>
          <div className="mt-8 grid gap-5">
            <Field label={t.name} name="name" autoComplete="given-name" maxLength={80} value={guestName} onChange={(e) => setName(e.target.value)} error={tried && !guestName.trim() ? t.nameMissing : undefined} />
            <TextArea label={t.note} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </>
      )}

      <div className="mt-8 border-t border-ink pt-4">
        <p className="flex items-baseline justify-between text-xl font-semibold"><span>{t.total}</span><span className="tabular-nums">{money(cart.totalCents)}</span></p>
        {vat.filter((v) => v.rate > 0).map((v) => <p key={v.rate} className="flex justify-between text-sm text-ink-soft"><span>{t.vat(v.rate)}</span><span className="tabular-nums">{money(v.vatCents)}</span></p>)}
      </div>
      {(order.error || stopped) && <p role="alert" className="mt-5 font-semibold text-danger">{order.error ? errorText(order.error) : `${stopped}.`}</p>}
      <Button type="submit" className="mt-5 w-full" busy={order.isPending} disabled={gone || !!stopped || me.isPending}>{me.data ? t.order : t.loginFirst}</Button>
    </form>
  );
}
