/**
 * True when a Supabase auth error says the provider identity is already linked to a different
 * user. auth-js documents this as the `identity_already_exists` ErrorCode.
 */
export function isIdentityAlreadyLinkedElsewhere(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  return (error as { code?: unknown }).code === 'identity_already_exists';
}
