/**
 * @file Password-change session revocation.
 *
 * Sessions are JWT-based with a 7-day max age and no server-side store, so a
 * stolen cookie stays valid until it expires. Stamping `User.passwordChangedAt`
 * on reset and rejecting any JWT issued before it forces re-authentication.
 */

/**
 * Returns true when a JWT (identified by its `issuedAt` claim, in seconds)
 * predates the user's last password change and therefore must be rejected.
 *
 * Fail-open when there is nothing to compare: tokens minted before this
 * feature have no `issuedAt`, and users who never reset have no timestamp.
 */
export function jwtIssuedBeforePasswordChange(
  issuedAtSeconds: number | undefined,
  passwordChangedAt: Date | string | null | undefined,
): boolean {
  if (!issuedAtSeconds || !passwordChangedAt) return false;

  const changedAtMs =
    passwordChangedAt instanceof Date
      ? passwordChangedAt.getTime()
      : new Date(passwordChangedAt).getTime();

  if (Number.isNaN(changedAtMs)) return false;

  // issuedAt is in whole seconds; compare with a 1s tolerance so a token issued
  // in the same second as the change is not spuriously rejected.
  return issuedAtSeconds * 1000 < changedAtMs - 1000;
}
