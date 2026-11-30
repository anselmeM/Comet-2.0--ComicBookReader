/**
 * Reject a promise if it does not settle within `ms`.
 *
 * Used around Upstash Redis calls: the SDK's fetch can hang for many seconds
 * when Redis is unreachable, and a hung cache lookup makes an API route look
 * like it is "thinking" for 10s. Callers catch the rejection and fall back to
 * their in-memory path.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms);
  });

  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  }) as Promise<T>;
}
