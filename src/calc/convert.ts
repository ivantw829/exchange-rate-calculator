import type { CurrencyCode } from '../config';

/** 以新臺幣為基準：1 新臺幣可以換多少單位的各幣別 */
export type Rates = Record<CurrencyCode, number>;

export function convert(amount: number, from: CurrencyCode, to: CurrencyCode, rates: Rates): number {
  if (from === to) return amount;
  return (amount / rates[from]) * rates[to];
}

/** 1 單位 code 等於多少新臺幣 */
export const twdPerUnit = (code: CurrencyCode, rates: Rates): number => 1 / rates[code];

export function decimalsFor(code: CurrencyCode, value: number): number {
  if (code === 'JPY') return Math.abs(value) >= 100 || value === 0 ? 0 : 2;
  return 2;
}

const formatters = new Map<string, Intl.NumberFormat>();
function fmt(min: number, max: number): Intl.NumberFormat {
  const key = `${min}-${max}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('zh-TW', { minimumFractionDigits: min, maximumFractionDigits: max });
    formatters.set(key, f);
  }
  return f;
}

/** 依幣別慣例格式化金額，加上千分位 */
export function formatMoney(value: number, code: CurrencyCode): string {
  const d = decimalsFor(code, value);
  return fmt(d, d).format(value);
}

/** 匯率固定顯示 4 位小數 */
export const formatRate = (value: number): string => fmt(4, 4).format(value);

/** 把使用者輸入中的數字加上千分位（保留使用者打的小數位數） */
export function formatExpression(expr: string): string {
  return expr.replace(/[0-9]+(\.[0-9]*)?/g, (num) => {
    const [i, d] = num.split('.');
    const grouped = fmt(0, 0).format(Number(i));
    return d === undefined ? grouped : `${grouped}.${d}`;
  });
}

/** 由換算結果取回可以繼續編輯的數字字串 */
export function toEditable(value: number, code: CurrencyCode): string {
  const d = decimalsFor(code, value);
  const s = value.toFixed(d);
  return d > 0 ? s.replace(/\.?0+$/, '') : s;
}
