import { describe, expect, it } from 'vitest';
import { brandPalette, contrast } from './index.ts';
import { normalizePhone } from './server.ts';

describe('normalizePhone', () => {
  it('treats national, spaced and international input as the same number', () => {
    const expected = '+4915123456789';
    for (const input of ['015123456789', '0151 2345 6789', '+49 151 23456789', '0049 151 23456789']) {
      expect(normalizePhone(input, 'DE')).toBe(expected);
    }
  });
  it('accepts visitors with a foreign number', () => {
    expect(normalizePhone('+44 7400 123456', 'DE')).toBe('+447400123456');
  });
  it('rejects nonsense', () => {
    expect(normalizePhone('12345', 'DE')).toBeNull();
    expect(normalizePhone('hello', 'DE')).toBeNull();
  });
});

describe('brandPalette', () => {
  it('stays legible for any brand colour', () => {
    const steps = ['00', '33', '66', '77', '99', 'cc', 'ff'];
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const p = brandPalette(`#${r}${g}${b}`);
      expect(contrast(p.brand, p.on)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.ink, '#ffffff')).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.deep, '#ffffff')).toBeGreaterThanOrEqual(15);
    }
  });
  it('refuses anything that is not a hex colour', () => {
    expect(() => brandPalette('red;}')).toThrow();
  });
});
