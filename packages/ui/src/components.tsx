import { LOCALES } from '@trishul/shared';
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes } from 'react';
import { useLocale } from './i18n.tsx';

const BUTTON = 'inline-flex min-h-12 items-center justify-center rounded-control px-5 font-semibold transition-[filter,background-color] duration-150 disabled:cursor-default disabled:opacity-60';
const VARIANTS = {
  primary: 'bg-brand text-brand-on enabled:hover:brightness-92 enabled:active:brightness-84',
  quiet: 'text-brand-ink underline decoration-1 underline-offset-4 enabled:hover:decoration-2',
  outline: 'border border-field bg-white text-ink enabled:hover:border-ink enabled:hover:bg-tint',
  onDeep: 'border border-on-deep-soft/50 text-white enabled:hover:bg-deep-raised',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  busy?: boolean;
}

export function Button({ variant = 'primary', busy = false, type = 'button', disabled, className = '', ...props }: ButtonProps) {
  return <button type={type} disabled={disabled || busy} aria-busy={busy} className={`${BUTTON} ${VARIANTS[variant]} ${className}`} {...props} />;
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}

export function Field({ label, hint, error, className = '', ...props }: FieldProps) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">{label}</label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={described || undefined}
        className={`mt-2 block min-h-12 w-full rounded-control border bg-white px-3.5 text-lg ${error ? 'border-danger' : 'border-field hover:border-ink'} ${className}`}
        {...props}
      />
      {hint && <p id={`${id}-hint`} className="mt-2 text-sm text-ink-soft">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}

const LANGUAGE_NAMES = { de: 'Deutsch', en: 'English' };

/** Sits on the dark frame. */
export function LanguageSwitch() {
  const { locale, setLocale } = useLocale();
  return (
    <div role="group" aria-label="Sprache / Language" className="flex">
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-label={LANGUAGE_NAMES[option]}
          aria-pressed={option === locale}
          onClick={() => setLocale(option)}
          className="min-h-11 min-w-11 px-2 text-sm font-semibold text-on-deep-soft uppercase underline-offset-6 hover:text-white aria-pressed:text-white aria-pressed:underline aria-pressed:decoration-2"
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** A full-screen message on a sheet, for when there is nothing else to show. */
export function Notice({ title, text, action }: { title: string; text?: string; action?: { label: string; onClick: () => void } }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-deep p-4">
      <div className="sheet w-full max-w-md px-6 py-10 text-center" role="status">
        <h1 className="text-2xl">{title}</h1>
        {text && <p className="mt-3 text-ink-soft">{text}</p>}
        {action && <Button className="mt-6" onClick={action.onClick}>{action.label}</Button>}
      </div>
    </main>
  );
}
