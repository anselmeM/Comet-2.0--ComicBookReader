/**
 * Clears runtime HTTP caches on sign-out.
 *
 * The service worker no longer caches authenticated API responses or rendered
 * HTML, but earlier builds did. Deleting the runtime caches here prevents a
 * browser that upgraded from the old SW from retaining another user's data.
 * The precached offline page/shell is intentionally kept.
 */
export async function clearRuntimeCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;

  try {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name !== 'offline-page').map((name) => caches.delete(name)));
  } catch {
    // Cache Storage may be unavailable (private mode, permissions). Sign-out
    // must still proceed.
  }
}
