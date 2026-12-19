const HEX = /^#[0-9a-f]{6}$/i;
const INK = '#16181d';
const WHITE = '#ffffff';

export const isHexColor = (value: string) => HEX.test(value);

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function darken(hex: string, factor: number): string {
  return `#${channels(hex)
    .map((c) => Math.round(c * factor).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Darkens a colour in small steps until it reaches this contrast with white. */
function darkenUntil(hex: string, ratio: number): string {
  let result = hex;
  for (let f = 0.97; contrast(result, WHITE) < ratio; f -= 0.03) result = darken(hex, Math.max(f, 0));
  return result;
}

/**
 * A restaurant can pick any colour, so derive the companions that keep text
 * legible: `on` sits on top of the brand colour, `ink` is the brand colour
 * darkened until it works as text on white, and `deep` is darkened further, for
 * the frame that carries white text.
 */
export function brandPalette(brand: string): { brand: string; on: string; ink: string; deep: string } {
  if (!isHexColor(brand)) throw new Error(`Not a #rrggbb colour: ${brand}`);
  const on = contrast(brand, WHITE) >= 4.5 ? WHITE : contrast(brand, INK) >= 4.5 ? INK : '#000000';
  // 5.5 rather than 4.5, so it also passes on lightly tinted backgrounds.
  return { brand, on, ink: darkenUntil(brand, 5.5), deep: darkenUntil(brand, 15) };
}
