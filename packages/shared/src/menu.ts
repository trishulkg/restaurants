import type { Locale } from './api.ts';

/** English may be empty; readers then see the German text. */
export type LocalizedText = Record<Locale, string>;
export const localize = (text: LocalizedText, locale: Locale) => text[locale] || text.de || text.en;

/** The 14 allergens that EU food information rules require on menus. */
export const ALLERGENS = [
  'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk',
  'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const ADDITIVES = ['colouring', 'preservative', 'antioxidant', 'flavour_enhancer', 'sweetener', 'caffeine', 'quinine', 'phosphate'] as const;
export type Additive = (typeof ADDITIVES)[number];

export const TAGS = ['vegetarian', 'vegan', 'spicy'] as const;
export type Tag = (typeof TAGS)[number];

export const VAT_RATES = [7, 19, 0] as const;

export interface MenuOption { id: string; name: LocalizedText; priceCents: number }
/** A choice on an item: min 1 and max 1 is "pick one"; min 0 is optional extras. */
export interface OptionGroup { id: string; name: LocalizedText; min: number; max: number; options: MenuOption[] }

export interface MenuItem {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  /** Includes VAT, as German menus must show it. */
  priceCents: number;
  vatRate: number;
  depositCents: number;
  allergens: Allergen[];
  additives: Additive[];
  tags: Tag[];
  photoUrl: string | null;
  available: boolean;
  optionGroups: OptionGroup[];
}

export interface MenuCategory { id: string; name: LocalizedText; visible: boolean; items: MenuItem[] }

export interface Menu {
  categories: MenuCategory[];
  ordering: { open: boolean; paused: boolean; onlinePayment: boolean };
}

/** The chosen options, or null if the choice breaks a group's rules or names an unknown option. */
export function chosenOptions(item: Pick<MenuItem, 'optionGroups'>, optionIds: readonly string[]): MenuOption[] | null {
  const wanted = new Set(optionIds);
  if (wanted.size !== optionIds.length) return null;
  const chosen: MenuOption[] = [];
  for (const group of item.optionGroups) {
    const picked = group.options.filter((o) => wanted.has(o.id));
    if (picked.length < group.min || picked.length > group.max) return null;
    chosen.push(...picked);
  }
  return chosen.length === wanted.size ? chosen : null;
}

/** Price of one piece with its options, without deposit. */
export const unitPrice = (item: Pick<MenuItem, 'priceCents'>, options: readonly MenuOption[]) =>
  options.reduce((sum, o) => sum + o.priceCents, item.priceCents);
