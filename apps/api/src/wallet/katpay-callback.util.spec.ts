import { extractCandidates, extractVirtualAccountPayment } from './katpay-callback.util';

describe('extractCandidates', () => {
  const ref = 'KCB-FUND-7c6f095d-4be3-4c6c-9b14-238a7b03039b';
  const uuid = 'cc81c551-cdbe-4d2a-97a8-f4c529d7eb64';

  it('finds merchant references and uuids anywhere in the body', () => {
    const out = extractCandidates({ event: 'x', data: { merchant_reference: ref, uuid, nested: [{ a: ref }] } });
    expect(out.references).toEqual([ref]);
    expect(out.uuids).toContain(uuid);
  });

  it('returns nothing for bodies that do not mention our payments', () => {
    const out = extractCandidates({ reference: 'A17Z3HEMPKRFUYHOBLYDNQROWUFGAG4FAIOCCE5YLEENL3QDGV', amount: 200 });
    expect(out.references).toEqual([]);
    expect(out.uuids).toEqual([]);
  });

  it('survives empty, string and unserialisable bodies', () => {
    expect(extractCandidates(undefined).references).toEqual([]);
    expect(extractCandidates(ref).references).toEqual([ref]);
    const circular: any = {}; circular.self = circular;
    expect(extractCandidates(circular)).toEqual({ references: [], uuids: [] });
  });
});

describe('extractVirtualAccountPayment', () => {
  it('reads the documented permanent-account payment and prefers the net amount', () => {
    const out = extractVirtualAccountPayment({
      event_type: 'virtual_account.payment_received',
      data: {
        virtual_account: { account_number: '9930012345' },
        merchant: { merchant_id: 'MERCH-123' },
        transaction: { id: 'PSDVA_123', order_status: 1, order_amount: 5000, currency: 'NGN' },
        fees: { gross_amount: 5000, fee_amount: 75, net_amount: 4925 },
      },
    });
    expect(out).toMatchObject({ accountNumber: '9930012345', providerReference: 'PSDVA_123', amountNaira: 4925, merchantId: 'MERCH-123' });
  });

  it('ignores other event types', () => {
    expect(extractVirtualAccountPayment({ event_type: 'payout.completed', data: {} })).toBeNull();
  });
});
