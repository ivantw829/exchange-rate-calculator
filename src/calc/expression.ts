/**
 * 安全的四則運算解析器（不使用 eval）。
 * 算式內部統一使用顯示用運算子：+ − × ÷
 */

export type Operator = '+' | '−' | '×' | '÷';
export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | '.' | Operator | 'back' | 'clear';

const OPERATORS: readonly string[] = ['+', '−', '×', '÷'];
const MAX_LENGTH = 40;
const MAX_INT_DIGITS = 12;
const MAX_DECIMALS = 4;

export const isOperator = (ch: string): ch is Operator => OPERATORS.includes(ch);

/** 把各種鍵盤輸入的字元正規化成算式用的字元，無法辨識時回傳 null */
export function normalizeChar(ch: string): string | null {
  if (/^[0-9]$/.test(ch)) return ch;
  switch (ch) {
    case '.': case '。': case '．': return '.';
    case '+': case '＋': return '+';
    case '-': case '−': case '–': case '－': return '−';
    case '*': case 'x': case 'X': case '×': case '＊': return '×';
    case '/': case '÷': case '／': return '÷';
    default: return null;
  }
}

/** 把任意文字（例如貼上的內容）清理成合法算式 */
export function sanitize(text: string): string {
  let expr = '';
  for (const raw of text.replace(/[,\s，]/g, '')) {
    const ch = normalizeChar(raw);
    if (ch === null) continue;
    expr = applyKey(expr, ch as Key);
  }
  return expr;
}

function lastNumber(expr: string): string {
  const m = expr.match(/[0-9.]*$/);
  return m ? m[0] : '';
}

/**
 * 在算式後面套用一個按鍵。
 * fresh = true 代表目前顯示的是「上一次的結果」，再輸入數字時要重新開始。
 */
export function applyKey(expr: string, key: Key, fresh = false): string {
  if (key === 'clear') return '';
  if (key === 'back') return expr.slice(0, -1);

  if (isOperator(key)) {
    if (expr === '') return '';
    const last = expr.slice(-1);
    if (isOperator(last)) return expr.slice(0, -1) + key;
    if (last === '.') expr = expr.slice(0, -1);
    return expr.length >= MAX_LENGTH ? expr : expr + key;
  }

  if (fresh) expr = '';
  if (expr.length >= MAX_LENGTH) return expr;
  const num = lastNumber(expr);

  if (key === '.') {
    if (num.includes('.')) return expr;
    return expr + (num === '' ? '0.' : '.');
  }

  // 數字或 00
  const [intPart, decPart] = num.split('.');
  if (decPart !== undefined) {
    if (decPart.length >= MAX_DECIMALS) return expr;
    const room = MAX_DECIMALS - decPart.length;
    return expr + key.slice(0, room);
  }
  if (num === '0' || num === '') {
    if (key === '00' || key === '0') return num === '0' ? expr : expr + '0';
    return (num === '0' ? expr.slice(0, -1) : expr) + key;
  }
  if (intPart.length >= MAX_INT_DIGITS) return expr;
  return expr + key.slice(0, MAX_INT_DIGITS - intPart.length);
}

export interface EvalResult {
  value: number | null;
  error?: string;
}

/** 計算算式。結尾若是運算子會忽略它；空字串視為 0 */
export function evaluate(expr: string): EvalResult {
  let s = expr;
  while (s && (isOperator(s.slice(-1)) || s.slice(-1) === '.')) s = s.slice(0, -1);
  if (s === '') return { value: 0 };

  const tokens = s.match(/[0-9]*\.?[0-9]+|[0-9]+\.?|[+−×÷]/g);
  if (!tokens || tokens.join('') !== s) return { value: null, error: '算式格式不正確' };

  // 先乘除，後加減
  const terms: number[] = [];
  const ops: Operator[] = [];
  let current = Number(tokens[0]);
  if (!Number.isFinite(current)) return { value: null, error: '算式格式不正確' };
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i] as Operator;
    const n = Number(tokens[i + 1]);
    if (!Number.isFinite(n)) return { value: null, error: '算式格式不正確' };
    if (op === '×') current *= n;
    else if (op === '÷') {
      if (n === 0) return { value: null, error: '無法除以零' };
      current /= n;
    } else {
      terms.push(current);
      ops.push(op);
      current = n;
    }
  }
  terms.push(current);
  let total = terms[0];
  for (let i = 0; i < ops.length; i++) total = ops[i] === '+' ? total + terms[i + 1] : total - terms[i + 1];

  if (!Number.isFinite(total)) return { value: null, error: '數字太大了' };
  return { value: Math.round(total * 1e8) / 1e8 };
}

export const hasOperator = (expr: string): boolean => /[+−×÷]/.test(expr.replace(/[+−×÷]$/, ''));

/** 給螢幕閱讀器念的算式 */
export function speakExpression(expr: string): string {
  return expr
    .replace(/\+/g, ' 加 ')
    .replace(/−/g, ' 減 ')
    .replace(/×/g, ' 乘 ')
    .replace(/÷/g, ' 除以 ')
    .trim();
}
