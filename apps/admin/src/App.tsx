import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Permission, StaffMember } from '@trishul/shared';
import { api, Button, fetchMe, LanguageSwitch, LoadFailure, useErrorText, useLive, useRestaurant } from '@trishul/ui';
import type { ComponentType } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router';
import { Customers } from './Customers.tsx';
import { History } from './History.tsx';
import { Login } from './Login.tsx';
import { MemberContext, useCan } from './member.ts';
import { MenuPage } from './Menu.tsx';
import { Messages } from './Messages.tsx';
import { Orders } from './Orders.tsx';
import { Reports } from './Reports.tsx';
import { Settings } from './Settings.tsx';
import { Staff } from './Staff.tsx';
import { Tables } from './Tables.tsx';
import { useTexts } from './texts.ts';

const meQuery = queryOptions({ queryKey: ['me'], queryFn: () => fetchMe<StaffMember>('/admin/me'), refetchInterval: 5 * 60_000 });

const PAGES = [
  ['orders', 'orders.progress', Orders], ['history', 'orders.manage', History], ['menu', 'menu.availability', MenuPage],
  ['tables', 'tables.edit', Tables], ['customers', 'customers.view', Customers], ['messages', 'messages.edit', Messages],
  ['reports', 'reports.view', Reports], ['staff', 'staff.edit', Staff], ['settings', 'settings.edit', Settings],
] as const satisfies readonly (readonly [string, Permission, ComponentType])[];

export function App() {
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  if (me.data === undefined) return me.error ? <LoadFailure error={me.error} onRetry={() => void me.refetch()} /> : <div className="min-h-dvh" aria-busy="true" />;
  if (me.data === null) return <Login onLogin={(member) => queryClient.setQueryData(meQuery.queryKey, member)} />;
  // Clearing everything keeps one person's data from showing for the next on a shared laptop.
  return <MemberContext value={me.data}><Shell member={me.data} onLogout={() => { queryClient.removeQueries({ predicate: (q) => !['restaurant', 'me'].includes(String(q.queryKey[0])) }); queryClient.setQueryData(meQuery.queryKey, null); }} /></MemberContext>;
}

function Shell({ member, onLogout }: { member: StaffMember; onLogout: () => void }) {
  const t = useTexts();
  const errorText = useErrorText();
  const restaurant = useRestaurant();
  const can = useCan();
  const logout = useMutation({ mutationFn: () => api('/admin/auth/logout', {}), onSuccess: onLogout });
  useLive('/admin/events', { orders: ['active', 'history', 'customers', 'messages', 'reports'], menu: ['menu', 'settings', 'restaurant'] });
  const pages = PAGES.filter(([, permission]) => can(permission));
  return (
    <div className="flex min-h-dvh flex-col bg-deep md:flex-row">
      <aside className="flex flex-col gap-4 px-5 py-4 text-white md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:overflow-y-auto md:py-7">
        <p className="font-display text-2xl leading-tight break-words">{restaurant.name}</p>
        <nav aria-label={t.nav} className="-mx-2 flex gap-1 overflow-x-auto md:flex-col">
          {pages.map(([path]) => <NavLink key={path} to={`/${path}`} className="flex min-h-11 shrink-0 items-center rounded-control px-3 text-on-deep-soft hover:text-white aria-[current=page]:bg-deep-raised aria-[current=page]:font-semibold aria-[current=page]:text-white">{t[path]}</NavLink>)}
        </nav>
        <div className="md:mt-auto">
          <p className="font-semibold break-words">{member.name}</p>
          <p className="text-sm text-on-deep-soft">{t.roles[member.role]}</p>
          {logout.error && <p role="alert" className="mt-2 text-sm font-semibold">{errorText(logout.error)}</p>}
          <div className="mt-3 flex items-center justify-between">
            <Button variant="onDeep" className="min-h-11 px-4 text-sm" busy={logout.isPending} onClick={() => logout.mutate()}>{t.logout}</Button>
            <LanguageSwitch />
          </div>
        </div>
      </aside>
      <main className="sheet mx-3 mb-3 min-w-0 grow px-5 py-7 md:my-3 md:ml-0 md:px-8 md:py-8">
        <Routes>
          {pages.map(([path, , Component]) => <Route key={path} path={path} element={<Component />} />)}
          <Route path="*" element={<Navigate to="/orders" replace />} />
        </Routes>
      </main>
    </div>
  );
}
