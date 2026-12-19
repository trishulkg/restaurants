import { expect, it } from 'vitest';
import { isOpen, type WeeklyHours } from './hours.ts';

// Monday to Sunday; Saturday runs past midnight.
const hours: WeeklyHours = [[], [{ from: '11:00', to: '14:00' }, { from: '17:00', to: '22:00' }], [], [], [], [{ from: '18:00', to: '02:00' }], [{ from: '00:00', to: '00:00' }]];
const at = (iso: string) => isOpen(hours, 'Europe/Berlin', new Date(iso));

it('follows the restaurant timezone, breaks and nights', () => {
  expect(at('2026-12-21T12:00:00Z')).toBe(false); // Monday, closed
  expect(at('2026-12-22T09:59:00Z')).toBe(false); // Tuesday 10:59
  expect(at('2026-12-22T10:00:00Z')).toBe(true);
  expect(at('2026-12-22T14:00:00Z')).toBe(false); // the break
  expect(at('2026-07-07T09:00:00Z')).toBe(true); // summer time: 11:00
  expect(at('2026-12-19T23:30:00Z')).toBe(true); // Saturday night, 00:30
  expect(at('2026-12-26T16:59:00Z')).toBe(false);
  expect(at('2026-12-20T20:00:00Z')).toBe(true); // Sunday, all day
});
