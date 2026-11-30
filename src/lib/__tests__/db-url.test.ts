import { describe, expect, it } from 'vitest';
import { withNeonPoolParams } from '../db-url';

const neon =
  'postgresql://user:pass@ep-spring-violet-ax7vv1g3-pooler.c-4.us-east-2.aws.neon.tech/neondb?sslmode=require';

describe('withNeonPoolParams', () => {
  it('returns undefined unchanged', () => {
    expect(withNeonPoolParams(undefined)).toBeUndefined();
  });

  it('leaves non-Neon URLs alone', () => {
    const url = 'postgresql://u:p@localhost:5432/db?sslmode=disable';
    expect(withNeonPoolParams(url)).toBe(url);
  });

  it('appends pool parameters to a Neon URL without a query', () => {
    const out = withNeonPoolParams(
      'postgresql://user:pass@ep-x-pooler.c-4.us-east-2.aws.neon.tech/neondb',
    );
    expect(out).toBe(
      'postgresql://user:pass@ep-x-pooler.c-4.us-east-2.aws.neon.tech/neondb?pgbouncer=true&connection_limit=1&connect_timeout=10&pool_timeout=10',
    );
  });

  it('appends with & when a query already exists', () => {
    const out = withNeonPoolParams(neon)!;
    expect(out.startsWith(`${neon}&pgbouncer=true`)).toBe(true);
    expect(out).toContain('connection_limit=1');
  });

  it('does not double-apply', () => {
    const once = withNeonPoolParams(neon)!;
    expect(withNeonPoolParams(once)).toBe(once);
  });
});
