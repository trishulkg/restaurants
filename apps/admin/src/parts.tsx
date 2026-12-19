import type { UseQueryResult } from '@tanstack/react-query';
import { Button, useErrorText } from '@trishul/ui';
import { useState, type ReactNode } from 'react';
import { useTexts } from './texts.ts';

export function Page({ title, intro, actions, children }: { title: string; intro?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="text-3xl">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {intro && <p className="mt-2 max-w-[65ch] text-ink-soft">{intro}</p>}
      <div className="mt-6">{children}</div>
    </>
  );
}

/** Shows the data once it is there, and a way out if it is not coming. */
export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const t = useTexts();
  const errorText = useErrorText();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <div className="py-8"><p role="alert" className="font-semibold text-danger">{errorText(query.error)}</p><Button className="mt-4" onClick={() => void query.refetch()}>{t.retry}</Button></div>;
  return <div aria-busy="true" className="grid animate-pulse gap-3 motion-reduce:animate-none">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 rounded-control bg-tint" />)}</div>;
}

export function ErrorLine({ error }: { error: unknown }) {
  const errorText = useErrorText();
  return error ? <p role="alert" className="font-semibold text-danger">{errorText(error)}</p> : null;
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="max-w-[60ch] border-t border-rule py-8 text-lg text-ink-soft">{children}</p>;

/** Deleting takes two clicks on the same spot instead of a pop-up. */
export function RemoveButton({ onRemove, busy, className = '' }: { onRemove: () => void; busy?: boolean; className?: string }) {
  const t = useTexts();
  const [asked, setAsked] = useState(false);
  return <Button variant="quiet" busy={busy ?? false} className={`${asked ? 'text-danger!' : ''} ${className}`} onBlur={() => setAsked(false)} onClick={() => asked ? onRemove() : setAsked(true)}>{asked ? t.reallyRemove : t.remove}</Button>;
}

export const toPrice = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
/** Reads "12,50" or "12.50"; null if it is not a price. */
export const toCents = (value: string) => (/^\d{1,5}([.,]\d{1,2})?$/.test(value.trim()) ? Math.round(Number(value.trim().replace(',', '.')) * 100) : null);

export const CELL = 'border-b border-rule py-3 pr-5 text-left align-baseline';
export function DataTable({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse border-t border-rule">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className={`${CELL} text-sm font-semibold text-ink-soft`}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
