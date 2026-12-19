import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/mobile';

/** Returns the number as E.164 (+49…), or null if it is not a valid mobile number (codes arrive by SMS). */
export function normalizePhone(input: string, country: string): string | null {
  const parsed = parsePhoneNumberFromString(input, country as CountryCode);
  return parsed?.isValid() ? parsed.number : null;
}

/** Formats an E.164 number for reading, e.g. "+49 1512 3456789". */
export function formatPhone(e164: string): string {
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}
