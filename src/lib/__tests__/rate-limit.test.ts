import { describe, expect, it } from 'vitest';
import { isAuthCriticalKey } from '../rate-limit';

describe('isAuthCriticalKey', () => {
  it.each(['auth_203.0.113.9', 'reg_1.2.3.4', 'reset_user@example.com', 'reset_complete_1.2.3.4'])(
    'treats %s as auth-critical (fail closed)',
    (key) => {
      expect(isAuthCriticalKey(key)).toBe(true);
    },
  );

  it.each(['user_abc', 'library_get_1.2.3.4', 'library_post_1.2.3.4'])(
    'does not fail closed for %s',
    (key) => {
      expect(isAuthCriticalKey(key)).toBe(false);
    },
  );
});
