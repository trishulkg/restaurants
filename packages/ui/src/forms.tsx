import { useEffect, useId, useRef, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, type InputHTMLAttributes } from 'react';
import { createTexts } from './i18n.tsx';

const CONTROL = 'mt-2 block w-full rounded-control border border-field bg-white px-3.5 hover:border-ink';

export function TextArea({ label, hint, className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string | undefined }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">{label}</label>
      <textarea id={id} rows={2} aria-describedby={hint ? `${id}-hint` : undefined} className={`${CONTROL} py-2.5 ${className}`} {...props} />
      {hint && <p id={`${id}-hint`} className="mt-2 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

export function Select({ label, children, className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">{label}</label>
      <select id={id} className={`${CONTROL} min-h-12 ${className}`} {...props}>{children}</select>
    </div>
  );
}

/** A full-width row to tick, with an optional detail on the right. */
export function Choice({ label, detail, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; detail?: ReactNode; hint?: ReactNode }) {
  return (
    <label className={`flex min-h-12 items-center gap-3 border-b border-rule py-2 ${props.disabled ? 'text-ink-soft' : 'cursor-pointer hover:bg-tint'}`}>
      <input className="size-5 shrink-0" {...props} />
      <span className="grow">{label}{hint && <span className="block text-sm text-ink-soft">{hint}</span>}</span>
      {detail && <span className="shrink-0 tabular-nums text-ink-soft">{detail}</span>}
    </label>
  );
}

const useTexts = createTexts({ de: { close: 'Schließen', less: 'Weniger', more: 'Mehr', quantity: 'Anzahl' }, en: { close: 'Close', less: 'Fewer', more: 'More', quantity: 'Quantity' } });

/** A sheet over the page: from the bottom on phones, centred on wider screens. */
export function Dialog({ title, onClose, children, footer, wide = false }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const t = useTexts();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={`dialog sheet m-auto mb-0 w-full max-w-none p-0 text-ink sm:mb-auto ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 sm:px-7 sm:pt-6">
          <h2 id={id} className="text-2xl break-words">{title}</h2>
          <button type="button" aria-label={t.close} onClick={onClose} className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-control hover:bg-tint">
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="grow overflow-y-auto px-5 pb-6 sm:px-7">{children}</div>
        {footer && <div className="border-t border-rule px-5 py-4 sm:px-7">{footer}</div>}
      </div>
    </dialog>
  );
}

export function Stepper({ value, min = 1, max = 50, name, onChange }: { value: number; min?: number; max?: number; name?: string; onChange: (value: number) => void }) {
  const t = useTexts();
  const button = 'grid size-11 place-items-center text-xl font-semibold text-brand-ink hover:bg-tint disabled:text-field disabled:opacity-60';
  return (
    <div role="group" aria-label={name ? `${t.quantity}: ${name}` : t.quantity} className="inline-flex shrink-0 items-center rounded-control border border-field bg-white">
      <button type="button" aria-label={t.less} className={button} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <span aria-live="polite" className="min-w-7 text-center font-semibold tabular-nums">{value}</span>
      <button type="button" aria-label={t.more} className={button} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
