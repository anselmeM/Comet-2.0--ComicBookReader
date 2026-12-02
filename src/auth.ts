import NextAuth, { CredentialsSignin } from 'next-auth';
import { getErrorMessage } from '@/lib/errors';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { db } from '@/lib/db';
import bcrypt from 'bcryptjs';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import Discord from 'next-auth/providers/discord';
import GitHub from 'next-auth/providers/github';
import { authConfig } from './auth.config';
import { logger } from '@/lib/logger';
import { jwtIssuedBeforePasswordChange } from '@/lib/session-revocation';
import { getAuthMeta } from '@/lib/auth-meta-cache';

/**
 * Thrown from `authorize` for states the UI must distinguish from a wrong
 * password (currently: account lockout). NextAuth surfaces
 * `error=CredentialsSignin&code=<code>` to the client so the login form can
 * render a specific message instead of the generic "invalid email or password".
 */
class AccountLockedError extends CredentialsSignin {
  code = 'account_locked';

  constructor(message: string) {
    super(message);
  }
}

/**
 * Precomputed bcrypt(cost 14) hash of a value nobody uses, compared against
 * when the supplied email has no usable password. Without this, unknown-email
 * requests return before any hashing while real accounts pay ~0.5-2s of bcrypt
 * work — a reliable account-enumeration timing oracle. The value is a throwaway
 * string, not a credential.
 */
const DUMMY_PASSWORD_HASH = '$2b$14$MGjxHh9X8WzVS54CH92yKuwqUSJmCX4CSxiYZ1wvtB3eQZd5bWEe6';

// Runtime validation for critical environment variables
const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';
const authSecret =
  process.env.AUTH_SECRET || (isBuildPhase ? 'dummy_secret_for_build_only' : undefined);
if (!authSecret || !authSecret.trim()) {
  throw new Error(
    'AUTH_SECRET environment variable is required but was not set. ' +
      'Generate one with: openssl rand -base64 32',
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(db),
  ...authConfig,
  secret: authSecret,
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger, session }) {
      // First, invoke the base authConfig jwt callback
      const updatedToken =
        (await authConfig.callbacks?.jwt?.({ token, user, trigger, session })) || token;

      // If we have a userId, fetch the latest plan, role, and password-change
      // stamp from the database to keep the session in sync.
      if (updatedToken?.userId) {
        try {
          // Cached for 30s in-process: this ran a fresh SELECT on every
          // authenticated request, which is costly on cold Neon connections.
          const dbUser = await getAuthMeta(updatedToken.userId as string, (id) =>
            db.user.findUnique({
              where: { id },
              select: { plan: true, role: true, passwordChangedAt: true },
            }),
          );

          // Revoke tokens issued before the last password change so a stolen or
          // reused JWT cannot survive a password reset.
          if (
            dbUser &&
            jwtIssuedBeforePasswordChange(
              updatedToken.issuedAt as number | undefined,
              dbUser.passwordChangedAt,
            )
          ) {
            logger.warn('[Auth] Rejecting token issued before password change', {
              userId: updatedToken.userId,
            });
            return null;
          }

          if (dbUser) {
            updatedToken.plan = dbUser.plan;
            updatedToken.role = dbUser.role;
          }
        } catch (err) {
          logger.error(
            '[Auth] Failed to refresh user plan/role from DB:',
            {},
            err instanceof Error ? err : undefined,
          );
        }
      }

      return updatedToken;
    },
  },
  providers: [
    // OAuth providers are registered only when their credentials exist, so a
    // missing env var degrades to "provider not offered" instead of breaking
    // login at boot with undefined clientId.
    ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID,
            clientSecret: process.env.AUTH_GOOGLE_SECRET,
          }),
        ]
      : []),
    ...(process.env.AUTH_DISCORD_ID && process.env.AUTH_DISCORD_SECRET
      ? [
          Discord({
            clientId: process.env.AUTH_DISCORD_ID,
            clientSecret: process.env.AUTH_DISCORD_SECRET,
          }),
        ]
      : []),
    ...(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET
      ? [
          GitHub({
            clientId: process.env.AUTH_GITHUB_ID,
            clientSecret: process.env.AUTH_GITHUB_SECRET,
          }),
        ]
      : []),
    Credentials({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'text', placeholder: 'name@example.com' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = (credentials.email as string).toLowerCase().trim();
        const password = credentials.password as string;

        try {
          // Match legacy rows case-insensitively on PostgreSQL. Registration
          // lowercases emails, but accounts created before that normalization
          // (or restored from an older database) may be stored with mixed case
          // and would otherwise never be found.
          const isPostgres = (process.env.DATABASE_URL ?? '').startsWith('postgres');
          const users = await db.user.findMany({
            where: {
              email: {
                equals: email,
                ...(isPostgres ? { mode: 'insensitive' as const } : {}),
              },
            },
          });

          if (!users || users.length === 0) {
            // Spend the same bcrypt work as the existing-account path so the
            // response time cannot reveal whether the email exists.
            await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
            logger.warn(`[Auth] Login failed: User not found for ${email}`);
            return null;
          }

          let matchedUser = null;
          let lockedUser = null;
          let attemptedUser = null;
          let comparedCredential = false;

          // Iterate through all accounts with this email to find the one with the matching password
          for (const user of users) {
            if (!user.password) continue;

            // Check for account lockout on each user
            if (user.lockoutUntil && user.lockoutUntil > new Date()) {
              lockedUser = user;
              continue; // Skip trying this locked account, check others
            }

            comparedCredential = true;
            const passwordsMatch = await bcrypt.compare(password, user.password);

            if (passwordsMatch) {
              matchedUser = user;
              break;
            }

            // Track the last account whose password was actually tested
            attemptedUser = user;
          }

          if (!comparedCredential) {
            // Accounts exist but none has a password (e.g. OAuth-only). Keep
            // the timing uniform with the password path.
            await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
          }

          if (matchedUser) {
            // Reset failed attempts on successful login
            if (matchedUser.failedAttempts > 0 || matchedUser.lockoutUntil) {
              await db.user.update({
                where: { id: matchedUser.id },
                data: { failedAttempts: 0, lockoutUntil: null },
              });
            }
            logger.info(`[Auth] Login success for ${email} (ID: ${matchedUser.id})`);
            return matchedUser;
          }

          if (lockedUser) {
            const minutesLeft = Math.ceil(
              (lockedUser.lockoutUntil!.getTime() - Date.now()) / 60000,
            );
            logger.warn(
              `[Auth] Login blocked: Account locked for ${email}. ${minutesLeft}m remaining.`,
            );
            // AuthError subclass so the client receives
            // `error=CredentialsSignin&code=account_locked` instead of an opaque
            // CallbackRouteError, letting the login form say "locked" rather
            // than misleadingly claiming the password is wrong.
            throw new AccountLockedError(
              `Account locked. Please try again in ${minutesLeft} minutes.`,
            );
          }

          // Handle failed attempt for the account that was actually tested
          const targetUser = attemptedUser ?? users[0];
          const newFailedAttempts = targetUser.failedAttempts + 1;
          const MAX_ATTEMPTS = 5;
          const LOCKOUT_DURATION_MIN = 15;

          const updateData: { failedAttempts: number; lockoutUntil?: Date } = {
            failedAttempts: newFailedAttempts,
          };

          if (newFailedAttempts >= MAX_ATTEMPTS) {
            const lockoutUntil = new Date(Date.now() + LOCKOUT_DURATION_MIN * 60 * 1000);
            updateData.lockoutUntil = lockoutUntil;
            logger.warn(`[Auth] Account locked: ${email} reached ${MAX_ATTEMPTS} failed attempts.`);
          }

          await db.user.update({
            where: { id: targetUser.id },
            data: updateData,
          });

          logger.warn(
            `[Auth] Login failed: Password mismatch for ${email}. Attempt ${newFailedAttempts}/${MAX_ATTEMPTS}`,
          );
          return null;
        } catch (dbError) {
          // Re-throw lockout error so it reaches the client as a typed
          // CredentialsSignin code rather than being swallowed as a generic
          // "invalid credentials" failure.
          if (
            dbError instanceof AccountLockedError ||
            getErrorMessage(dbError)?.includes('Account locked')
          ) {
            throw dbError;
          }
          logger.error(
            '[Auth] Database error during authorize',
            {},
            dbError instanceof Error ? dbError : undefined,
          );
          return null;
        }
      },
    }),
  ],
});
