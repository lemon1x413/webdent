import { checkToothChart } from './tooth-chart';

describe('checkToothChart', () => {
  it('takes FDI teeth with known states', () => {
    expect(() => checkToothChart({})).not.toThrow();
    expect(() => checkToothChart({ 11: 'CARIES', 48: 'MISSING', 85: 'FILLING' })).not.toThrow();
  });

  it('rejects unknown teeth and states', () => {
    for (const chart of [
      { 19: 'CARIES' },
      { 56: 'CARIES' },
      { 10: 'CARIES' },
      { 11: 'BROKEN' },
      { 11: 1 },
    ]) {
      expect(() => checkToothChart(chart)).toThrow();
    }
  });
});
