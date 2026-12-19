import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, Button, useErrorText } from '@trishul/ui';
import { useNavigate } from 'react-router';
import { meQuery } from './me.ts';
import { useTexts } from './texts.ts';

export function Home() {
  const t = useTexts();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  const logout = useMutation({
    mutationFn: () => api('/guest/auth/logout', {}),
    onSuccess: () => queryClient.setQueryData(meQuery.queryKey, null),
  });
  const error = me.error ?? logout.error;

  return (
    <>
      <div className="my-auto py-6 text-center">
        <h1 className="text-3xl">{t.noMenu}</h1>
        <p className="mx-auto mt-3 max-w-[34ch] text-lg text-balance text-ink-soft">{t.noMenuText}</p>
      </div>
      <div className="min-h-18 border-t border-rule pt-5">
        {error && <p role="alert" className="mb-4 font-semibold text-danger">{errorText(error)}</p>}
        {me.data && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p>{t.loggedInAs} <strong className="whitespace-nowrap tabular-nums">{me.data.phone}</strong></p>
            <Button variant="quiet" className="-mx-5" busy={logout.isPending} onClick={() => logout.mutate()}>{t.logout}</Button>
          </div>
        )}
        {me.data === null && <Button className="w-full" onClick={() => navigate('/login')}>{t.login}</Button>}
      </div>
    </>
  );
}
