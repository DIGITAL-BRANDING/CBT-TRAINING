export const DEFAULT_ADMIN_PASSWORD = 'ChangeMe123!';

export function isLocalDatabase(url: string | undefined) {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url ?? '').hostname);
  } catch {
    return false;
  }
}

/** Returns why these details cannot be used for an administrator, or null if they can. */
export function adminProblem(email: string, password: string) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return 'SEED_ADMIN_EMAIL must be a real email address.';
  if (password === DEFAULT_ADMIN_PASSWORD) return 'Choose your own SEED_ADMIN_PASSWORD, not the default one.';
  // bcrypt ignores everything after 72 bytes, and the login form rejects longer input.
  if (password.length < 12 || Buffer.byteLength(password) > 72) return 'SEED_ADMIN_PASSWORD must be 12 to 72 characters.';
  return null;
}
