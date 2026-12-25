import { StudentServicesService } from './student-services.service';

function setup(providerStatus: string) {
  const order = { id: 'o1', userId: 'u1', kind: 'AIRTIME', status: 'PENDING', providerReference: 'ref', providerStatus: 'pending', details: {} };
  const db = { serviceOrder: { findFirst: jest.fn().mockResolvedValue(order), update: jest.fn(({ data }) => ({ ...order, ...data })) } };
  const ktech = { transaction: jest.fn().mockResolvedValue({ status: true, data: { status: providerStatus, reference: 'ref' } }) };
  const wallet = { settleServiceOrder: jest.fn() };
  const commerce = { updateTransaction: jest.fn() };
  return { wallet, service: new StudentServicesService(db as any, ktech as any, wallet as any, {} as any, commerce as any) };
}

describe('refreshing a service order', () => {
  it.each([['failed', false], ['successful', true]])('settles the held money when the supplier says %s', async (status, delivered) => {
    const { service, wallet } = setup(status);
    await service.refresh('o1', 'u1');
    expect(wallet.settleServiceOrder).toHaveBeenCalledWith('o1', delivered, expect.anything());
  });

  it('keeps the money held while the order is still pending', async () => {
    const { service, wallet } = setup('processing');
    await service.refresh('o1', 'u1');
    expect(wallet.settleServiceOrder).not.toHaveBeenCalled();
  });
});
