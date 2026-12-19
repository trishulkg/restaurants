import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Customer, OtpRequested } from '@trishul/shared';
import { api, ApiFailure, Button, Field, useErrorText, useLocale } from '@trishul/ui';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { meQuery } from './me.ts';
import { useTexts } from './texts.ts';

export function Login() {
  const t = useTexts();
  const errorText = useErrorText();
  const { locale } = useLocale();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Only our own cart page may be named here, never an address from outside.
  const next = params.get('next') === 'cart' ? '/cart' : '/orders';
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<OtpRequested | null>(null);
  const [resent, setResent] = useState(false);

  const request = useMutation({
    mutationFn: (number: string) => api<OtpRequested>('/guest/auth/otp', { phone: number }),
    onSuccess: (result) => { setResent(sent !== null); setSent(result); setCode(''); verify.reset(); },
  });
  const verify = useMutation({
    mutationFn: () => api<Customer>('/guest/auth/verify', { phone: sent!.phone, code, locale }),
    onSuccess: (customer) => {
      queryClient.setQueryData(meQuery.queryKey, customer);
      void navigate(next, { replace: true });
    },
  });

  if (!sent) {
    // The server says "invalid request" for input too short to be a number at all.
    const error = request.error instanceof ApiFailure && request.error.code === 'invalid_request' ? new ApiFailure('invalid_phone') : request.error;
    return (
      <form key="phone" noValidate onSubmit={(event) => { event.preventDefault(); request.mutate(phone); }}>
        <h1 className="text-3xl">{t.login}</h1>
        <p className="mt-3 mb-8 max-w-[45ch] text-ink-soft">{next === '/cart' ? t.loginWhy : t.loginText}</p>
        <Field label={t.phone} type="tel" name="phone" autoComplete="tel" autoFocus value={phone} maxLength={32}
          onChange={(event) => setPhone(event.target.value)} error={error ? errorText(error) : undefined} />
        <Button type="submit" className="mt-6 w-full" busy={request.isPending}>{t.sendCode}</Button>
        <Button variant="quiet" className="mt-2 w-full" onClick={() => navigate(next === '/cart' ? '/cart' : '/')}>{t.back}</Button>
      </form>
    );
  }

  // Fewer than six digits is an invalid request to the server, and a wrong code to the guest.
  const failure = verify.error ?? request.error;
  const error = failure instanceof ApiFailure && failure.code === 'invalid_request' ? new ApiFailure('invalid_code') : failure;
  return (
    <form key="code" noValidate onSubmit={(event) => { event.preventDefault(); verify.mutate(); }}>
      <h1 className="text-3xl">{t.enterCode}</h1>
      <p className="mt-3 mb-8 max-w-[45ch] text-ink-soft">{t.sentTo(sent.phone)}</p>
      <Field label={t.code} inputMode="numeric" name="code" autoComplete="one-time-code" autoFocus value={code} maxLength={6}
        className="font-semibold tracking-[0.3em] tabular-nums" hint={sent.demo ? t.demo : undefined}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} error={error ? errorText(error) : undefined} />
      <Button type="submit" className="mt-6 w-full" busy={verify.isPending}>{t.login}</Button>
      <div className="mt-2 flex flex-wrap justify-center">
        <Button variant="quiet" busy={request.isPending} onClick={() => request.mutate(sent.phone)}>{t.newCode}</Button>
        <Button variant="quiet" onClick={() => { setSent(null); request.reset(); verify.reset(); }}>{t.otherPhone}</Button>
      </div>
      <p role="status" className="text-center text-sm text-ink-soft">{resent && request.isSuccess ? t.newCodeSent : ''}</p>
    </form>
  );
}
