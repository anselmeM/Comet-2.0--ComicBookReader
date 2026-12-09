/**
 * The Prisma client typed as a bag of mocks.
 *
 * Route tests `vi.mock('@/lib/db')` with `vi.fn()` delegates, but a plain
 * `import { db } from '@/lib/db'` keeps the real Prisma type, so every
 * `.mockResolvedValue(...)` was a type error. Import `dbMock as db` instead:
 * the runtime object is the same mocked module, only the type is loosened.
 *
 * Kept out of `api-helpers.ts` on purpose: this module imports `@/lib/db`, and
 * test files with an async `vi.mock('@/lib/db')` factory that imports
 * api-helpers would deadlock on the circular await.
 */
import { db as realDb } from '@/lib/db';

export const dbMock = realDb as unknown as Record<string, any>;
