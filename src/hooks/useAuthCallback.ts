import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useNotification } from '@/components/atoms/Toast';
import { signOut, useSession } from 'next-auth/react';
import { logger } from '@/lib/logger';
import { clearRuntimeCaches } from '@/lib/clear-client-caches';
import { deleteUserDB, deleteLegacyDB } from '@/lib/idb';

/**
 * Hook to provide a centralized authentication error handler.
 *
 * 401 means the session is gone: clear this user's local caches and sign out.
 * 403 means the user lacks permission for *this action* — it must not destroy
 * their offline library or log them out.
 */
export function useAuthCallback() {
  const router = useRouter();
  const { triggerNotification } = useNotification();
  const { data: session } = useSession();
  const userId = session?.user?.id;

  /**
   * Handles authentication/authorization errors.
   *
   * @param response - Optional Fetch Response object to check status
   * @param error - Optional error object that might contain a status property
   * @param force - Explicit sign-out (e.g. user-initiated)
   * @returns {Promise<boolean>} True if the error was handled, false otherwise.
   */
  const handleAuthError = useCallback(
    async (response?: Response | null, error?: unknown, force = false) => {
      const status = response?.status || (error as { status?: number } | null)?.status;
      const isUnauthorized = status === 401;
      const isForbidden = status === 403;

      // Permission denied is not a session failure. Show a toast and keep the
      // user (and their offline data) where they are.
      if (isForbidden && !force) {
        triggerNotification('You do not have permission to perform this action.', 'error');
        return true;
      }

      if (isUnauthorized || force) {
        // Clear only this user's local data, and only on a real sign-out.
        try {
          if (userId) await deleteUserDB(userId);
          await deleteLegacyDB();
          await clearRuntimeCaches();
          await signOut({ redirect: false });
        } catch (e) {
          logger.error(
            '[useAuthCallback] Failed to clear session/cache:',
            {},
            e instanceof Error ? e : undefined,
          );
        }

        triggerNotification('Your session has expired. Please log in again.', 'error');

        // Capture current path to return after re-login
        const currentPath =
          typeof window !== 'undefined' ? window.location.pathname + window.location.search : '';

        const loginUrl = new URL(
          '/login',
          typeof window !== 'undefined'
            ? window.location.origin
            : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3100',
        );

        loginUrl.searchParams.set('error', 'SessionExpired');
        if (currentPath && !currentPath.includes('/login') && !currentPath.includes('/register')) {
          loginUrl.searchParams.set('callbackUrl', currentPath);
        }

        router.push(loginUrl.pathname + loginUrl.search);
        return true;
      }

      return false;
    },
    [router, triggerNotification, userId],
  );

  return { handleAuthError };
}
