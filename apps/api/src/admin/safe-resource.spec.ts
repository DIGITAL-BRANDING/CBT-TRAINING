import { onlyWritable, safeResource, withoutSecretFilters } from './safe-resource';

describe('admin panel data rules', () => {
  it('writes only allow-listed fields', () => {
    expect(onlyWritable('User', { name: 'A', role: 'ADMIN', passwordHash: 'x', email: 'e' })).toEqual({ name: 'A', role: 'ADMIN' });
    expect(onlyWritable('Wallet', { balanceKobo: 100000 })).toEqual({});
    expect(onlyWritable('WalletTransaction', { status: 'COMPLETED' })).toEqual({});
  });
  it('never filters on secrets', () => {
    expect(withoutSecretFilters({ filters: { passwordHash: 'a', name: 'b' } }).filters).toEqual({ name: 'b' });
  });
  it('strips secrets from everything read', () => {
    class Base { prepareReturnValues(row: object) { return { ...row }; } }
    expect(new (safeResource(Base))().prepareReturnValues({ id: '1', passwordHash: 'x', providerData: {} })).toEqual({ id: '1' });
  });
});
