export const LOCALES = ['de', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const STAFF_ROLES = ['owner', 'manager', 'cashier', 'kitchen'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Everything a browser may know about a restaurant before anyone logs in. */
export interface RestaurantPublic {
  slug: string;
  name: string;
  street: string;
  postalCode: string;
  city: string;
  country: string;
  currency: string;
  timezone: string;
  defaultLocale: Locale;
  brandColor: string;
  logoUrl: string | null;
  /** Legal pages, as plain text. Null until the restaurant adds them. */
  imprint: string | null;
  privacyPolicy: string | null;
}

export interface OtpRequested {
  /** The number the code went to, formatted for reading. */
  phone: string;
  /** True while every phone number shares the same demo code. */
  demo: boolean;
}

export interface Customer {
  /** Formatted for reading, e.g. "+49 1512 3456789". */
  phone: string;
  name: string | null;
}

export interface StaffMember {
  name: string;
  email: string;
  role: StaffRole;
}

/** The API answers failures with `{ error: ErrorCode }`; the apps translate it. */
export const ERROR_CODES = [
  'restaurant_not_found',
  'invalid_request',
  'invalid_phone',
  'invalid_code',
  'code_expired',
  'too_many_requests',
  'invalid_login',
  'not_logged_in',
  'forbidden',
  'not_found',
  'closed',
  'item_unavailable',
  'prices_changed',
  'table_not_found',
  'order_changed',
  'payment_required',
  'payment_failed',
  'invalid_amount',
  'email_taken',
  'category_not_empty',
  'invalid_photo',
  'server_error',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
