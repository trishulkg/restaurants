import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StaffMember } from '@trishul/shared';
import { api, Button, fetchMe, LanguageSwitch, LoadFailure, useErrorText, useRestaurant } from '@trishul/ui';
import { Login } from './Login.tsx';
import { Overview } from './Overview.tsx';
import { useTexts } from './texts.ts';

const meQuery = queryOptions({ queryKey: ['me'], queryFn: () => fetchMe<StaffMember>('/admin/me') });

export function App() {
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  if (me.error) return <LoadFailure error={me.error} onRetry={() => void me.refetch()} />;
  if (me.data === undefined) return <div className="min-h-dvh" aria-busy="true" />;
  if (me.data === null) return <Login onLogin={(member) => queryClient.setQueryData(meQuery.queryKey, member)} />;
  // Clearing everything keeps one person's data from showing for the next on a shared laptop.
  return <Shell member={me.data} onLogout={() => { queryClient.removeQueries({ predicate: (q) => !['restaurant', 'me'].includes(String(q.queryKey[0])) }); queryClient.setQueryData(meQuery.queryKey, null); }} />;
}

function Shell({ member, onLogout }: { member: StaffMember; onLogout: () => void }) {
  const t = useTexts();
  const errorText = useErrorText();
  const restaurant = useRestaurant();
  const logout = useMutation({ mutationFn: () => api('/admin/auth/logout', {}), onSuccess: onLogout });
  return (
    <div className="flex min-h-dvh flex-col bg-deep md:flex-row">
      <aside className="flex flex-col gap-5 px-5 py-5 text-white md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:py-7">
        <p className="font-display text-2xl leading-tight break-words">{restaurant.name}</p>
        <nav aria-label={t.nav}>
          <a href="/" aria-current="page" className="-mx-2 flex min-h-11 items-center rounded-control bg-deep-raised px-3 font-semibold">{t.overview}</a>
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
      <main className="sheet mx-3 mb-3 grow px-6 py-8 md:my-3 md:ml-0 md:px-10 md:py-9"><Overview /></main>
    </div>
  );
}
