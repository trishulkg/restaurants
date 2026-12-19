import { useMutation } from '@tanstack/react-query';
import type { StaffMember } from '@trishul/shared';
import { api, ApiFailure, Button, Field, LanguageSwitch, useErrorText, useRestaurant } from '@trishul/ui';
import { useTexts } from './texts.ts';

export function Login({ onLogin }: { onLogin: (member: StaffMember) => void }) {
  const t = useTexts();
  const errorText = useErrorText();
  const restaurant = useRestaurant();
  const login = useMutation({ mutationFn: (body: object) => api<StaffMember>('/admin/auth/login', body), onSuccess: onLogin });
  // An address the server cannot read as an email is, to the person, just a wrong login.
  const error = login.error instanceof ApiFailure && login.error.code === 'invalid_request' ? new ApiFailure('invalid_login') : login.error;
  return (
    <div className="flex min-h-dvh flex-col bg-deep p-3">
      <div className="flex justify-end"><LanguageSwitch /></div>
      <div className="mx-auto my-auto w-full max-w-md pb-14">
        <p className="mb-6 text-center font-display text-4xl text-balance break-words text-white">{restaurant.name}</p>
        <main className="sheet px-6 py-8 sm:px-9">
          <h1 className="text-2xl">{t.login}</h1>
          <p className="mt-1 text-ink-soft">{t.loginText}</p>
          <form className="mt-6 grid gap-5" onSubmit={(event) => { event.preventDefault(); login.mutate(Object.fromEntries(new FormData(event.currentTarget))); }}>
            <Field label={t.email} name="email" type="email" autoComplete="username" autoFocus required maxLength={254} />
            <Field label={t.password} name="password" type="password" autoComplete="current-password" required maxLength={200} error={error ? errorText(error) : undefined} />
            <Button type="submit" className="mt-1 w-full" busy={login.isPending}>{t.login}</Button>
          </form>
        </main>
      </div>
    </div>
  );
}
