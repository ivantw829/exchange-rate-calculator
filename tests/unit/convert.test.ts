import { describe, expect, it } from 'vitest';
import { convert, formatExpression, formatMoney, toEditable, twdPerUnit, type Rates } from '../../src/calc/convert';

const rates: Rates = { TWD: 1, USD: 0.03125, JPY: 4.8, CNY: 0.225, EUR: 0.028 };

describe('convert', () => {
  it('新臺幣換外幣', () => {
    expect(convert(1000, 'TWD', 'USD', rates)).toBeCloseTo(31.25);
  });
  it('外幣換新臺幣', () => {
    expect(convert(100, 'USD', 'TWD', rates)).toBeCloseTo(3200);
  });
  it('外幣換外幣經過新臺幣', () => {
    expect(convert(1, 'USD', 'JPY', rates)).toBeCloseTo(153.6);
  });
  it('單位匯率', () => {
    expect(twdPerUnit('USD', rates)).toBe(32);
  });
});

describe('format', () => {
  it('日圓不顯示小數，其他兩位', () => {
    expect(formatMoney(4800.4, 'JPY')).toBe('4,800');
    expect(formatMoney(31.256, 'USD')).toBe('31.26');
    expect(formatMoney(12.5, 'JPY')).toBe('12.50');
  });
  it('算式加上千分位並保留小數', () => {
    expect(formatExpression('1234567.5×1000')).toBe('1,234,567.5×1,000');
    expect(formatExpression('12.')).toBe('12.');
  });
  it('可編輯的數字', () => {
    expect(toEditable(31.2, 'USD')).toBe('31.2');
    expect(toEditable(4800.4, 'JPY')).toBe('4800');
    expect(toEditable(100, 'USD')).toBe('100');
  });
});
