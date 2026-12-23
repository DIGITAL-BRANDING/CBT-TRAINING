import { adminProblem, DEFAULT_ADMIN_PASSWORD, isLocalDatabase } from './admin-account';

describe('admin account rules', () => {
  it('accepts a proper email and password', () => {
    expect(adminProblem('boss@example.com', 'a-long-password')).toBeNull();
  });

  it.each([
    ['not-an-email', 'a-long-password'],
    ['boss@example.com', DEFAULT_ADMIN_PASSWORD],
    ['boss@example.com', 'short'],
    ['boss@example.com', 'x'.repeat(73)],
  ])('rejects %s / %s', (email, password) => {
    expect(adminProblem(email, password)).not.toBeNull();
  });

  it('tells a local database from a hosted one', () => {
    expect(isLocalDatabase('postgresql://u:p@localhost:5432/db')).toBe(true);
    expect(isLocalDatabase('postgresql://u:p@aws-0-eu.pooler.supabase.com:6543/postgres')).toBe(false);
    expect(isLocalDatabase(undefined)).toBe(false);
  });
});
