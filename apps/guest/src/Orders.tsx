import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chosenOptions, isFinished, type Order } from '@trishul/shared';
import { api, Button, useErrorText, useFormat } from '@trishul/ui';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCart } from './cart.tsx';
import { meQuery } from './me.ts';
import { menuQuery, ordersQuery } from './queries.ts';
import { useTexts } from './texts.ts';

export function Orders() {
  const t = useTexts();
  const errorText = useErrorText();
  const { text, money, dayTime } = useFormat();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const cart = useCart();
  const menu = useQuery(menuQuery);
  const me = useQuery(meQuery);
  const orders = useQuery({ ...ordersQuery, enabled: !!me.data });
  const [missing, setMissing] = useState(false);
  const logout = useMutation({
    mutationFn: () => api('/guest/auth/logout', {}),
    onSuccess: () => { queryClient.removeQueries({ queryKey: ['orders'] }); queryClient.setQueryData(meQuery.queryKey, null); },
  });
  const again = (order: Order) => {
    const items = menu.data?.categories.flatMap((c) => c.items) ?? [];
    let skipped = false;
    for (const line of order.lines) {
      const item = items.find((i) => i.id === line.itemId);
      const optionIds = line.options.map((o) => o.id);
      if (item?.available && chosenOptions(item, optionIds)) cart.add(item.id, { optionIds, quantity: line.quantity, note: line.note });
      else skipped = true;
    }
    if (skipped) setMissing(true); else void navigate('/cart');
  };

  const error = me.error ?? orders.error ?? logout.error;
  return (
    <>
      <h1 className="text-3xl">{t.myOrders}</h1>
      {error && <p role="alert" className="mt-4 font-semibold text-danger">{errorText(error)}</p>}
      {missing && <p role="status" className="mt-4 font-semibold">{t.someGone}</p>}
      {me.data === null && <div className="my-auto py-8 text-center"><p className="mx-auto max-w-[34ch] text-lg text-balance text-ink-soft">{t.noOrdersText}</p><Button className="mt-6 w-full" onClick={() => navigate('/login')}>{t.login}</Button></div>}
      {orders.data?.length === 0 && <div className="my-auto py-8 text-center"><p className="text-xl font-semibold">{t.noOrders}</p><Button className="mt-5" onClick={() => navigate('/')}>{t.toMenu}</Button></div>}
      <ul className="mt-4 grow">
        {orders.data?.map((order) => (
          <li key={order.id} className="border-b border-rule">
            <Link to={`/orders/${order.id}`} className="-mx-3 block rounded-control px-3 pt-4 pb-2 hover:bg-tint">
              <span className="flex items-baseline justify-between gap-4"><span className="text-lg font-semibold">{t.steps[order.status]}</span><span className="tabular-nums">{money(order.totalCents)}</span></span>
              <span className="block truncate text-ink-soft">{order.lines.map((l) => `${l.quantity}× ${text(l.name)}`).join(', ')}</span>
              <span className="block text-sm text-ink-soft">{t.orderNo(order.number)}, {dayTime(order.createdAt)}</span>
            </Link>
            {isFinished(order.status) && <Button variant="quiet" className="-ml-5 min-h-11 text-sm" onClick={() => again(order)}>{t.again}</Button>}
          </li>
        ))}
      </ul>
      {me.data && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6">
          <p>{t.loggedInAs} <strong className="whitespace-nowrap tabular-nums">{me.data.phone}</strong></p>
          <Button variant="quiet" className="-mx-5" busy={logout.isPending} onClick={() => logout.mutate()}>{t.logout}</Button>
        </div>
      )}
    </>
  );
}
