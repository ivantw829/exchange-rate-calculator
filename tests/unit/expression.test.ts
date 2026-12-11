import { describe, expect, it } from 'vitest';
import { applyKey, evaluate, sanitize, speakExpression, type Key } from '../../src/calc/expression';

const type = (keys: string[], start = '') => keys.reduce((e, k) => applyKey(e, k as Key), start);

describe('applyKey', () => {
  it('輸入數字並處理開頭的 0', () => {
    expect(type(['0', '0', '5'])).toBe('5');
    expect(type(['00'])).toBe('0');
    expect(type(['1', '00'])).toBe('100');
  });

  it('小數點只能有一個，且最多 4 位小數', () => {
    expect(type(['.', '5'])).toBe('0.5');
    expect(type(['1', '.', '2', '.', '3'])).toBe('1.23');
    expect(type(['1', '.', '1', '2', '3', '4', '5'])).toBe('1.1234');
  });

  it('連按運算子會取代前一個', () => {
    expect(type(['1', '+', '×'])).toBe('1×');
    expect(type(['+'])).toBe('');
  });

  it('退格與清除', () => {
    expect(type(['1', '2', 'back'])).toBe('1');
    expect(type(['1', '2', 'clear'])).toBe('');
  });

  it('fresh 狀態輸入數字會重新開始，輸入運算子會接著算', () => {
    expect(applyKey('300', '5', true)).toBe('5');
    expect(applyKey('300', '×', true)).toBe('300×');
  });

  it('整數最多 12 位', () => {
    expect(type(Array(15).fill('9'))).toBe('999999999999');
  });
});

describe('evaluate', () => {
  it('先乘除後加減', () => {
    expect(evaluate('1+2×3').value).toBe(7);
    expect(evaluate('10−4÷2').value).toBe(8);
    expect(evaluate('1200×3').value).toBe(3600);
  });

  it('結尾的運算子與空字串', () => {
    expect(evaluate('5+').value).toBe(5);
    expect(evaluate('').value).toBe(0);
  });

  it('處理浮點誤差', () => {
    expect(evaluate('0.1+0.2').value).toBe(0.3);
  });

  it('除以零回傳錯誤', () => {
    const r = evaluate('5÷0');
    expect(r.value).toBeNull();
    expect(r.error).toBe('無法除以零');
  });
});

describe('sanitize', () => {
  it('清理貼上的文字', () => {
    expect(sanitize('NT$ 1,234.5')).toBe('1234.5');
    expect(sanitize('12*3-4/2')).toBe('12×3−4÷2');
    expect(sanitize('abc')).toBe('');
  });
});

describe('speakExpression', () => {
  it('把符號念成中文', () => {
    expect(speakExpression('12×3')).toBe('12 乘 3');
  });
});
