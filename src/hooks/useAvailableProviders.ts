'use client';

import { useEffect, useState } from 'react';

export type OAuthProviderId = 'google' | 'github' | 'discord';

const OAUTH_IDS: OAuthProviderId[] = ['google', 'github', 'discord'];

/**
 * Reads the providers Auth.js actually has configured.
 *
 * The login/register pages used to render Google/GitHub/Discord buttons
 * unconditionally, but when those env credentials are absent /api/auth/providers
 * exposes only `credentials` — so every social button was a dead control.
 */
export function useAvailableProviders() {
  const [providers, setProviders] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let active = true;

    fetch('/api/auth/providers')
      .then((res) => (res.ok ? res.json() : {}))
      .then((data) => {
        if (active) setProviders(data ?? {});
      })
      .catch(() => {
        if (active) setProviders({});
      });

    return () => {
      active = false;
    };
  }, []);

  const isAvailable = (id: OAuthProviderId) => Boolean(providers?.[id]);
  const available = OAUTH_IDS.filter((id) => Boolean(providers?.[id]));

  return {
    loaded: providers !== null,
    available,
    anyAvailable: available.length > 0,
    isAvailable,
  };
}
