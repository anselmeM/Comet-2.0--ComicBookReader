import { describe, expect, it } from 'vitest';
import { jwtIssuedBeforePasswordChange } from '@/lib/session-revocation';

describe('jwtIssuedBeforePasswordChange', () => {
  const changedAt = new Date('2026-01-01T00:00:00.000Z');
  const changedAtSeconds = Math.floor(changedAt.getTime() / 1000);

  it('rejects a token issued before the password change', () => {
    expect(jwtIssuedBeforePasswordChange(changedAtSeconds - 60, changedAt)).toBe(true);
  });

  it('accepts a token issued after the password change', () => {
    expect(jwtIssuedBeforePasswordChange(changedAtSeconds + 60, changedAt)).toBe(false);
  });

  it('accepts a token issued in the same second (tolerance)', () => {
    expect(jwtIssuedBeforePasswordChange(changedAtSeconds, changedAt)).toBe(false);
  });

  it('fails open when there is no issuedAt or no password change', () => {
    expect(jwtIssuedBeforePasswordChange(undefined, changedAt)).toBe(false);
    expect(jwtIssuedBeforePasswordChange(changedAtSeconds - 60, null)).toBe(false);
    expect(jwtIssuedBeforePasswordChange(changedAtSeconds - 60, undefined)).toBe(false);
  });

  it('accepts string timestamps', () => {
    expect(jwtIssuedBeforePasswordChange(changedAtSeconds - 60, changedAt.toISOString())).toBe(true);
  });

  it('fails open on an invalid timestamp', () => {
    expect(jwtIssuedBeforePasswordChange(changedAtSeconds - 60, 'not-a-date')).toBe(false);
  });
});
