import type { ErrorCode } from '@trishul/shared';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import type { Env } from './env.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  constructor(status: number, code: ErrorCode) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function parse<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError(400, 'invalid_request');
  return result.data;
}

export const GUEST_COOKIE = 'guest_session';
export const STAFF_COOKIE = 'staff_session';

const cookieOptions = (env: Env) => ({ path: '/api', httpOnly: true, sameSite: 'lax', secure: env.COOKIE_SECURE }) as const;

export const setSessionCookie = (reply: FastifyReply, env: Env, name: string, token: string, expires: Date) =>
  reply.setCookie(name, token, { ...cookieOptions(env), expires });

export const clearSessionCookie = (reply: FastifyReply, env: Env, name: string) =>
  reply.clearCookie(name, cookieOptions(env));
