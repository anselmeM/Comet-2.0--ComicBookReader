/**
 * @file TanStack Query + Session Provider wrapper
 *
 * Client-side providers that must wrap the entire app.
 * Kept here so the root layout can remain a Server Component.
 */
'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider } from 'next-auth/react';
import { MotionConfig } from 'framer-motion';
import { useState, type ReactNode } from 'react';
import { NotificationProvider } from '@/components/atoms/Toast';

interface ProvidersProps {
  children: ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  // Create a stable QueryClient that lives for the tab's lifetime
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000, // 5 minutes
            gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
            refetchOnWindowFocus: true,
            retry: 1,
            // Never pause a read because the browser reports offline. When the
            // online flag is stale (common in some browsers/WebViews) the query
            // never fires and pages stay on their loading state forever.
            networkMode: 'always',
          },
        },
      }),
  );

  return (
    <SessionProvider>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <NotificationProvider>{children}</NotificationProvider>
        </QueryClientProvider>
      </MotionConfig>
    </SessionProvider>
  );
}
