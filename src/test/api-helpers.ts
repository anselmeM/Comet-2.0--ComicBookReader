/**
 * Shared helpers for API route tests.
 *
 * Routes are exercised directly: `@/lib/api-middleware`'s `withAuth` is mocked
 * to identity in each spec, so handlers receive a fake session; `@/lib/db` is
 * mocked to a per-test `createMockDb()` whose instances are wired through
 * `vi.hoisted` + `Object.assign` so tests can set return values.
 */
import { vi } from 'vitest';
import type { Invitation, User } from '@prisma/client';

export const fakeSession = {
  user: {
    id: 'user-1',
    plan: 'FREE',
    hasCompletedOnboarding: true,
    name: 'Test User',
    email: 'test@example.com',
  },
};

/** A route handler called directly, with the session injected as 3rd arg. */
export type RouteHandler = (
  req?: Request,
  context?: unknown,
  session?: typeof fakeSession,
) => Promise<Response>;

/**
 * Types the handlers of a route module as directly callable functions.
 *
 * The real exports are `withAuth` wrappers with two parameters `(req, ctx)`,
 * but tests mock `withAuth` to identity and pass the session as a third
 * argument, so calling them as `GET(req, undefined, session)` was a type
 * error. `asRoute(await import('./route'))` preserves the mock behaviour
 * while matching how the tests invoke the handlers.
 */
export function asRoute<T extends Record<string, unknown>>(
  mod: T,
): { [K in keyof T]: RouteHandler } {
  return mod as unknown as { [K in keyof T]: RouteHandler };
}

export function createUserFixture(overrides: Partial<User> = {}): User {
  const now = new Date('2026-01-01T00:00:00.000Z');

  return {
    id: 'user-1',
    name: 'Test User',
    email: 'test@example.com',
    emailVerified: null,
    password: null,
    passwordChangedAt: null,
    resetToken: null,
    resetTokenExpiry: null,
    image: null,
    role: 'USER',
    plan: 'FREE',
    hasCompletedOnboarding: true,
    defaultReadingMode: 'single-page',
    theme: 'dark',
    createdAt: now,
    updatedAt: now,
    failedAttempts: 0,
    lockoutUntil: null,
    readingStreak: 0,
    lastReadDate: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    stripePriceId: null,
    stripeCurrentPeriodEnd: null,
    clerkId: null,
    ...overrides,
  };
}

export function createInvitationFixture(overrides: Partial<Invitation> = {}): Invitation {
  return {
    id: 'invitation-1',
    senderId: 'sender-1',
    email: 'test@example.com',
    status: 'PENDING',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

/** Build a JSON request (used by POST/PUT handlers). */
export function jsonRequest(url: string, body?: unknown, init: RequestInit = {}): Request {
  return new Request(url, {
    method: init.method ?? 'POST',
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
    body: body === undefined ? (init.body as BodyInit | undefined) : JSON.stringify(body),
    ...init,
  });
}

/** Build a GET request. */
export function getRequest(url: string, init: RequestInit = {}): Request {
  return new Request(url, { method: 'GET', ...init });
}

/**
 * A prisma-like mock covering every model the tested routes touch. The
 * interactive `$transaction(fn)` runs `fn(mockDb)` so the callback receives
 * the same mocked models; array transactions resolve in parallel.
 */
export function createMockDb() {
  const db: Record<string, any> = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    comic: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    readingProgress: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
      aggregate: vi.fn(),
    },
    readingSession: {
      findFirst: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    invitation: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
    directMessage: {
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    friendship: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    friendRequest: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    userBadge: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  };

  db.$transaction = vi.fn(async (arg: unknown) => {
    if (typeof arg === 'function') return arg(db);
    if (Array.isArray(arg)) return Promise.all(arg);
    return arg;
  });

  return db;
}
