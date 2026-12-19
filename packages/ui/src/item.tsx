import { chosenOptions, unitPrice, type Additive, type Allergen, type MenuItem, type OrderStatus, type PaymentState, type Tag } from '@trishul/shared';
import { useState } from 'react';
import { Button } from './components.tsx';
import { Choice, Dialog, Stepper, TextArea } from './forms.tsx';
import { useFormat } from './format.ts';
import { createTexts } from './i18n.tsx';

interface FoodTexts { allergens: Record<Allergen, string>; additives: Record<Additive, string>; tags: Record<Tag, string> }
/** Names for allergens, additives and dietary tags. */
export const useFoodTexts = createTexts<FoodTexts>({
  de: {
    allergens: { gluten: 'Gluten', crustaceans: 'Krebstiere', eggs: 'Eier', fish: 'Fisch', peanuts: 'Erdnüsse', soy: 'Soja', milk: 'Milch', nuts: 'Schalenfrüchte', celery: 'Sellerie', mustard: 'Senf', sesame: 'Sesam', sulphites: 'Sulfite', lupin: 'Lupinen', molluscs: 'Weichtiere' },
    additives: { colouring: 'mit Farbstoff', preservative: 'mit Konservierungsstoff', antioxidant: 'mit Antioxidationsmittel', flavour_enhancer: 'mit Geschmacksverstärker', sweetener: 'mit Süßungsmittel', caffeine: 'koffeinhaltig', quinine: 'chininhaltig', phosphate: 'mit Phosphat' },
    tags: { vegetarian: 'Vegetarisch', vegan: 'Vegan', spicy: 'Scharf' },
  },
  en: {
    allergens: { gluten: 'gluten', crustaceans: 'crustaceans', eggs: 'eggs', fish: 'fish', peanuts: 'peanuts', soy: 'soy', milk: 'milk', nuts: 'tree nuts', celery: 'celery', mustard: 'mustard', sesame: 'sesame', sulphites: 'sulphites', lupin: 'lupin', molluscs: 'molluscs' },
    additives: { colouring: 'with colouring', preservative: 'with preservative', antioxidant: 'with antioxidant', flavour_enhancer: 'with flavour enhancer', sweetener: 'with sweetener', caffeine: 'contains caffeine', quinine: 'contains quinine', phosphate: 'with phosphate' },
    tags: { vegetarian: 'Vegetarian', vegan: 'Vegan', spicy: 'Spicy' },
  },
});

export const useOrderTexts = createTexts<{ status: Record<OrderStatus, string>; payment: Record<PaymentState, string> }>({
  de: {
    status: { awaiting_payment: 'Wartet auf Zahlung', placed: 'Neu', accepted: 'Angenommen', preparing: 'In Zubereitung', ready: 'Fertig', completed: 'Abgeschlossen', rejected: 'Abgelehnt', cancelled: 'Storniert' },
    payment: { unpaid: 'Offen', paid: 'Bezahlt', partly_refunded: 'Teilweise erstattet', refunded: 'Erstattet' },
  },
  en: {
    status: { awaiting_payment: 'Waiting for payment', placed: 'New', accepted: 'Accepted', preparing: 'Being prepared', ready: 'Ready', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled' },
    payment: { unpaid: 'Unpaid', paid: 'Paid', partly_refunded: 'Partly refunded', refunded: 'Refunded' },
  },
});

const useTexts = createTexts({
  de: { contains: 'Enthält', noAllergens: 'Keine kennzeichnungspflichtigen Allergene angegeben.', pickOne: 'Bitte eins wählen', upTo: (n: number) => `Bis zu ${n}`, between: (a: number, b: number) => `${a} bis ${b} wählen`, note: 'Anmerkung', noteHint: 'Zum Beispiel: ohne Zwiebeln', deposit: (p: string) => `zzgl. ${p} Pfand`, missing: 'Wähle noch:' },
  en: { contains: 'Contains', noAllergens: 'No declarable allergens listed.', pickOne: 'Choose one', upTo: (n: number) => `Up to ${n}`, between: (a: number, b: number) => `Choose ${a} to ${b}`, note: 'Note', noteHint: 'For example: no onions', deposit: (p: string) => `plus ${p} deposit`, missing: 'Still to choose:' },
});

export interface Picked { optionIds: string[]; quantity: number; note: string }

/** Choose options, amount and a note for one item. */
export function ItemDialog({ item, action, onClose, onAdd, disabled }: { item: MenuItem; action: string; onClose: () => void; onAdd: (picked: Picked) => void; disabled?: string | undefined }) {
  const t = useTexts();
  const food = useFoodTexts();
  const { text, money } = useFormat();
  const [picked, setPicked] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);

  const options = item.optionGroups.flatMap((g) => g.options).filter((o) => picked.includes(o.id));
  const price = (unitPrice(item, options) + item.depositCents) * quantity;
  const missing = item.optionGroups.filter((g) => g.options.filter((o) => picked.includes(o.id)).length < g.min);
  const add = () => {
    setTried(true);
    if (chosenOptions(item, picked)) onAdd({ optionIds: picked, quantity, note: note.trim() });
  };

  return (
    <Dialog title={text(item.name)} onClose={onClose} footer={disabled ? <p className="py-2 text-center font-semibold">{disabled}</p> : (
      <>
        {tried && missing.length > 0 && <p role="alert" className="mb-3 font-semibold text-danger">{t.missing} {missing.map((g) => text(g.name)).join(', ')}</p>}
        <div className="flex items-center gap-3">
          <Stepper value={quantity} onChange={setQuantity} />
          <Button className="grow gap-2 px-3" onClick={add}>{action} <span className="tabular-nums">{money(price)}</span></Button>
        </div>
      </>
    )}>
      {item.photoUrl && <img src={item.photoUrl} alt="" className="mb-4 aspect-3/2 w-full rounded-control object-cover" />}
      {text(item.description) && <p className="text-lg">{text(item.description)}</p>}
      <p className="mt-2 font-semibold tabular-nums">{money(item.priceCents)}{item.depositCents > 0 && <span className="font-normal text-ink-soft"> {t.deposit(money(item.depositCents))}</span>}</p>
      {item.optionGroups.map((group) => {
        const single = group.min === 1 && group.max === 1;
        const chosen = group.options.filter((o) => picked.includes(o.id)).length;
        return (
          <fieldset key={group.id} className="mt-6">
            <legend className="font-semibold">{text(group.name)}</legend>
            <p className="border-b border-rule pb-2 text-sm text-ink-soft">{single ? t.pickOne : group.min > 0 ? t.between(group.min, group.max) : t.upTo(group.max)}</p>
            {group.options.map((option) => (
              <Choice key={option.id} type={single ? 'radio' : 'checkbox'} name={group.id} label={text(option.name)} detail={option.priceCents ? `+ ${money(option.priceCents)}` : undefined}
                checked={picked.includes(option.id)} disabled={!single && !picked.includes(option.id) && chosen >= group.max}
                onChange={(e) => setPicked((all) => single ? [...all.filter((id) => !group.options.some((o) => o.id === id)), option.id] : e.target.checked ? [...all, option.id] : all.filter((id) => id !== option.id))} />
            ))}
          </fieldset>
        );
      })}
      {!disabled && <div className="mt-6"><TextArea label={t.note} hint={t.noteHint} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></div>}
      <p className="mt-6 text-sm text-ink-soft">
        {item.allergens.length ? `${t.contains}: ${item.allergens.map((a) => food.allergens[a]).join(', ')}.` : t.noAllergens}
        {item.additives.length > 0 && ` ${item.additives.map((a) => food.additives[a]).join(', ')}.`}
      </p>
    </Dialog>
  );
}
