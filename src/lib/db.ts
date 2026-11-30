/**
 * @file Prisma Client Singleton
 * 
 * Prevents multiple PrismaClient instances during Next.js hot-reload in development.
 * Must only be imported in Server Components and API routes — never in client code.
 * 
 * @example
 * import { db } from '@/lib/db';
 * const comics = await db.comic.findMany({ where: { userId } });
 */
import { PrismaClient } from '@prisma/client';
import { withNeonPoolParams } from './db-url';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Use the Neon pooler with a single connection per serverless instance. The env
// var itself is a sensitive Vercel secret; the parameters are applied at runtime.
const datasourceUrl = withNeonPoolParams(process.env.DATABASE_URL);

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'error', 'warn']
        : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = db;
}
