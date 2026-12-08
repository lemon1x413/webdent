import { visitTotal } from './visit-total';

describe('visitTotal', () => {
  it('adds price × quantity without float errors', () => {
    expect(visitTotal([]).toString()).toBe('0');
    const lines = [
      { price: '0.1', quantity: 3 },
      { price: '1800.55', quantity: 2 },
    ];
    expect(visitTotal(lines).toString()).toBe('3601.4');
  });
});
