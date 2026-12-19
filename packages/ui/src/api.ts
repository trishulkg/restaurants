import { ERROR_CODES, type ErrorCode } from '@trishul/shared';

export class ApiFailure extends Error {
  readonly code: ErrorCode | 'offline';
  constructor(code: ErrorCode | 'offline') {
    super(code);
    this.code = code;
  }
}

/** Calls the API. Passing a body makes it a POST. Failures throw ApiFailure. */
export async function api<T>(path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, body && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure('offline');
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;
  throw new ApiFailure(ERROR_CODES.find((code) => code === data?.error) ?? 'server_error');
}

/** The logged-in person, or null when nobody is. Other failures still throw. */
export async function fetchMe<T>(path: string): Promise<T | null> {
  try {
    return await api<T>(path);
  } catch (error) {
    if (error instanceof ApiFailure && error.code === 'not_logged_in') return null;
    throw error;
  }
}

/** Retry only what can fix itself: a dropped connection or a server hiccup. */
export const retry = (count: number, error: Error) =>
  count < 2 && error instanceof ApiFailure && (error.code === 'offline' || error.code === 'server_error');
