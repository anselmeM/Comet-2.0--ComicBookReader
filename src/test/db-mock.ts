/**
 * The Prisma client typed as mocks, preserving its model and method names.
 *
 * Route tests `vi.mock('@/lib/db')` with `vi.fn()` delegates, but a plain
 * `import { db } from '@/lib/db'` keeps the real Prisma type, so every
 * `.mockResolvedValue(...)` was a type error. Import `dbMock as db` instead:
 * the runtime object is the same mocked module, only the methods are mocks.
 *
 * `DeepMock` keeps the client's keys (so a misspelled model or method is still
 * an error) and keeps each method's parameters typed for `toHaveBeenCalledWith`
 * assertions. Return values are intentionally loose (`any`): tests feed
 * partial fixtures, which full Prisma payload types would reject.
 *
 * Kept out of `api-helpers.ts` on purpose: this module imports `@/lib/db`, and
 * test files with an async `vi.mock('@/lib/db')` factory that imports
 * api-helpers would deadlock on the circular await.
 */
import type { Mock } from 'vitest';
import { db as realDb } from '@/lib/db';

export type DeepMock<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => unknown
    ? Mock<(...args: A) => any>
    : T[K] extends object
      ? DeepMock<T[K]>
      : T[K];
};

export const dbMock = realDb as unknown as DeepMock<typeof realDb>;
