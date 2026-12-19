import { useQuery } from '@tanstack/react-query';
import type { MenuItem } from '@trishul/shared';
import { Button, ItemDialog, useErrorText, useFoodTexts, useFormat } from '@trishul/ui';
import { useState } from 'react';
import { useCart } from './cart.tsx';
import { menuQuery } from './queries.ts';
import { useTexts } from './texts.ts';

export function MenuPage() {
  const t = useTexts();
  const errorText = useErrorText();
  const { text } = useFormat();
  const cart = useCart();
  const menu = useQuery(menuQuery);
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  if (!menu.data) {
    if (!menu.error) return <MenuLoading />;
    return <div className="my-auto text-center"><p role="alert" className="font-semibold text-danger">{errorText(menu.error)}</p><Button className="mt-5" onClick={() => void menu.refetch()}>{t.menu}</Button></div>;
  }
  const { categories, ordering } = menu.data;
  if (!categories.length) return <div className="my-auto py-6 text-center"><h2 className="text-3xl">{t.noMenu}</h2><p className="mx-auto mt-3 max-w-[34ch] text-lg text-balance text-ink-soft">{t.noMenuText}</p></div>;

  const wanted = search.trim().toLocaleLowerCase();
  const shown = categories
    .map((c) => ({ ...c, items: c.items.filter((i) => !wanted || `${text(i.name)} ${text(i.description)}`.toLocaleLowerCase().includes(wanted)) }))
    .filter((c) => c.items.length);
  const open = categories.flatMap((c) => c.items).find((i) => i.id === openId);
  const stopped = !ordering.open ? t.closed : ordering.paused ? t.paused : undefined;

  return (
    <>
      {stopped && <p className="mb-6 font-semibold text-balance">{ordering.open ? t.pausedText : t.closedText}</p>}
      <input type="search" aria-label={t.search} placeholder={t.search} value={search} onChange={(e) => setSearch(e.target.value)}
        className="min-h-12 w-full rounded-control border border-field bg-white px-3.5 text-lg placeholder:text-ink-soft hover:border-ink" />
      {!wanted && categories.length > 1 && (
        <nav aria-label={t.categories} className={`sticky top-0 z-5 -mx-5 mt-2 flex gap-1 overflow-x-auto border-b border-rule px-3 sm:-mx-10 sm:px-8 ${stopped ? 'bg-[inherit]' : 'bg-white'}`}>
          {categories.map((c) => <a key={c.id} href={`#${c.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(c.id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }}
            className="inline-flex min-h-12 shrink-0 items-center rounded-control px-3 font-semibold text-brand-ink hover:bg-tint">{text(c.name)}</a>)}
        </nav>
      )}
      {!shown.length && <p className="py-12 text-center text-lg text-ink-soft">{t.noMatch}</p>}
      {shown.map((c) => (
        <section key={c.id} id={c.id} className="scroll-mt-14 pt-8">
          <h2 className="text-3xl">{text(c.name)}</h2>
          <ul className="mt-2">{c.items.map((item) => <li key={item.id} className="border-b border-rule last:border-0"><ItemRow item={item} inCart={cart.countOf(item.id)} onOpen={() => setOpenId(item.id)} /></li>)}</ul>
        </section>
      ))}
      <p className="mt-8 text-sm text-ink-soft">{t.vatNote}</p>
      {open && <ItemDialog item={open} action={t.add} disabled={stopped ?? (open.available ? undefined : t.soldOut)} onClose={() => setOpenId(null)} onAdd={(picked) => { cart.add(open.id, picked); setOpenId(null); }} />}
    </>
  );
}

function ItemRow({ item, inCart, onOpen }: { item: MenuItem; inCart: number; onOpen: () => void }) {
  const t = useTexts();
  const food = useFoodTexts();
  const { text, money } = useFormat();
  // "from" only when the cheapest required choice still costs extra.
  const extra = item.optionGroups.reduce((sum, g) => sum + g.options.map((o) => o.priceCents).sort((a, b) => a - b).slice(0, g.min).reduce((a, b) => a + b, 0), 0);
  const varies = item.optionGroups.some((g) => g.min > 0 && g.options.some((o) => o.priceCents > 0));
  const price = money(item.priceCents + extra);
  return (
    <button type="button" onClick={onOpen} className="-mx-3 flex w-[calc(100%+1.5rem)] items-start gap-4 rounded-control px-3 py-4 text-left hover:bg-tint">
      <span className={`min-w-0 grow ${item.available ? '' : 'text-ink-soft'}`}>
        <span className="flex items-baseline justify-between gap-4">
          <span className="text-lg leading-snug font-semibold break-words">{text(item.name)}</span>
          <span className="shrink-0 text-lg tabular-nums">{varies ? t.from(price) : price}</span>
        </span>
        {text(item.description) && <span className="mt-0.5 block max-w-[46ch] text-ink-soft">{text(item.description)}</span>}
        <span className="mt-1 flex flex-wrap gap-x-3 text-sm empty:hidden">
          {item.tags.map((tag) => <span key={tag} className="text-ink-soft">{food.tags[tag]}</span>)}
          {item.depositCents > 0 && <span className="text-ink-soft">{t.deposit(money(item.depositCents))}</span>}
          {!item.available && <span className="font-semibold text-ink">{t.soldOut}</span>}
          {inCart > 0 && <span className="font-semibold text-brand-ink">{t.inCart(inCart)}</span>}
        </span>
      </span>
      {item.photoUrl && <img src={item.photoUrl} alt="" loading="lazy" className={`size-20 shrink-0 rounded-control object-cover ${item.available ? '' : 'opacity-50'}`} />}
    </button>
  );
}

const MenuLoading = () => (
  <div aria-busy="true" className="animate-pulse motion-reduce:animate-none">
    <div className="h-12 rounded-control bg-tint" />
    {[0, 1, 2, 3, 4].map((i) => <div key={i} className="border-b border-rule py-5"><div className="h-5 w-1/2 rounded-control bg-tint" /><div className="mt-3 h-4 w-3/4 rounded-control bg-tint" /></div>)}
  </div>
);
