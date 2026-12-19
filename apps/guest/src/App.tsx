import { useQuery } from '@tanstack/react-query';
import { api, LanguageSwitch, useErrorText, useLive, useFormat, useRestaurant } from '@trishul/ui';
import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { CartProvider, useCart } from './cart.tsx';
import { Checkout } from './Checkout.tsx';
import { Legal } from './Legal.tsx';
import { Login } from './Login.tsx';
import { meQuery } from './me.ts';
import { MenuPage } from './Menu.tsx';
import { OrderPage } from './Order.tsx';
import { Orders } from './Orders.tsx';
import { menuQuery } from './queries.ts';
import { useTexts } from './texts.ts';

export function App() {
  return <CartProvider><Frame /></CartProvider>;
}

/** A table's QR code opens /?table=CODE. Remembers the table, then tidies the address. */
function useTableFromLink() {
  const [params, setParams] = useSearchParams();
  const [error, setError] = useState<unknown>(null);
  const { sitAt } = useCart();
  const code = params.get('table');
  useEffect(() => {
    if (!code) return;
    api<{ name: string }>(`/tables/${encodeURIComponent(code)}`)
      .then(({ name }) => { sitAt({ code, name }); setError(null); }, setError)
      .finally(() => setParams({}, { replace: true }));
  }, [code]);
  return error;
}

function Frame() {
  const t = useTexts();
  const errorText = useErrorText();
  const restaurant = useRestaurant();
  const { pathname } = useLocation();
  const me = useQuery(meQuery);
  const menu = useQuery(menuQuery);
  const { money } = useFormat();
  const cart = useCart();
  const tableError = useTableFromLink();
  // Opens a fresh connection after login, because the server ties it to the person.
  useLive(`/guest/events${me.data ? '?guest' : ''}`, { orders: ['orders'], menu: ['menu', 'restaurant'] });
  // Braces matter: newer browsers return a promise here, and React would take it for a cleanup.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  const home = pathname === '/';
  const lit = !menu.data || (menu.data.ordering.open && !menu.data.ordering.paused);
  const showCart = home && cart.count > 0;
  return (
    <div className={`mx-auto flex min-h-dvh max-w-2xl flex-col bg-deep px-3 sm:px-6 ${showCart ? 'pb-24' : 'pb-3 sm:pb-6'}`}>
      <div className="flex items-center justify-between pt-1">
        <Link to={home ? '/orders' : '/'} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-on-deep-soft hover:text-white">{home ? t.myOrders : `← ${t.menu}`}</Link>
        <LanguageSwitch />
      </div>
      {home ? (
        <header className="px-2 pt-2 pb-7 text-center text-white">
          {restaurant.logoUrl && <img src={restaurant.logoUrl} alt="" className="mx-auto mb-4 h-16 w-auto" />}
          <h1 className="text-5xl leading-none break-words hyphens-auto sm:text-6xl">{restaurant.name}</h1>
          <p className="mt-3 text-on-deep-soft">{restaurant.street}, {restaurant.postalCode} {restaurant.city}</p>
          {menu.data && <p className="mt-1 font-semibold">{!menu.data.ordering.open ? t.closed : menu.data.ordering.paused ? t.paused : t.open}</p>}
        </header>
      ) : <p className="px-2 pt-1 pb-5 text-center font-display text-2xl text-white">{restaurant.name}</p>}
      {tableError !== null && <p role="alert" className="mb-3 px-2 text-center font-semibold text-white">{errorText(tableError)}</p>}
      {cart.seat && home && (
        <div className="mb-3 flex items-center justify-center gap-2 text-white">
          <span className="font-semibold">{t.table(cart.seat.name)}</span>
          <button type="button" onClick={() => cart.sitAt(null)} className="min-h-11 px-2 text-sm text-on-deep-soft underline underline-offset-4 hover:text-white">{t.leaveTable}</button>
        </div>
      )}
      <main className={`${lit || !home ? 'sheet' : 'sheet-unlit'} flex grow flex-col px-5 py-7 sm:px-10 sm:py-10`}>
        <Routes>
          <Route index element={<MenuPage />} />
          <Route path="cart" element={<Checkout />} />
          <Route path="login" element={<Login />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderPage />} />
          <Route path="imprint" element={<Legal title={t.imprint} text={restaurant.imprint} />} />
          <Route path="privacy" element={<Legal title={t.privacy} text={restaurant.privacyPolicy} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="flex justify-center gap-2 pt-2 text-sm text-on-deep-soft">
        <Link to="/imprint" className="inline-flex min-h-11 items-center px-3 hover:text-white">{t.imprint}</Link>
        <Link to="/privacy" className="inline-flex min-h-11 items-center px-3 hover:text-white">{t.privacy}</Link>
      </footer>
      {showCart && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-deep-raised bg-deep">
          <div className="mx-auto max-w-2xl px-3 py-3 sm:px-6">
            <Link to="/cart" className="flex min-h-13 items-center justify-between rounded-control bg-brand px-5 font-semibold text-brand-on hover:brightness-92">
              <span>{t.toCart} ({cart.count})</span><span className="tabular-nums">{money(cart.totalCents)}</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
