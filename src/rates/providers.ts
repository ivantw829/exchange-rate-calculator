import { FOREIGN, type CurrencyCode } from '../config';
import type { Rates } from '../calc/convert';

export interface RateSnapshot {
  rates: Rates;
  /** 資料來源公布的更新時間（毫秒） */
  updatedAt: number;
  /** 本機抓到資料的時間（毫秒） */
  fetchedAt: number;
  provider: string;
}

const TIMEOUT_MS = 10_000;

async function getJson(url: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function pickRates(source: Record<string, unknown>, lower: boolean): Rates {
  const rates = { TWD: 1 } as Rates;
  for (const code of FOREIGN) {
    const v = Number(source[lower ? code.toLowerCase() : code]);
    if (!Number.isFinite(v) || v <= 0) throw new Error(`缺少 ${code} 匯率`);
    rates[code as CurrencyCode] = v;
  }
  return rates;
}

/** 主來源：ExchangeRate-API 的免金鑰端點 */
async function fromErApi(): Promise<RateSnapshot> {
  const data = (await getJson('https://open.er-api.com/v6/latest/TWD')) as {
    result: string;
    rates: Record<string, number>;
    time_last_update_unix: number;
  };
  if (data.result !== 'success') throw new Error('open.er-api 回傳失敗');
  return {
    rates: pickRates(data.rates, false),
    updatedAt: data.time_last_update_unix * 1000,
    fetchedAt: Date.now(),
    provider: 'ExchangeRate-API',
  };
}

const fawazUrls = (date: string) => [
  `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/twd.min.json`,
  `https://${date}.currency-api.pages.dev/v1/currencies/twd.min.json`,
];

/** 備援來源：fawazahmed0/exchange-api（jsDelivr 與 Cloudflare Pages 兩個鏡像） */
async function fromFawaz(date = 'latest'): Promise<RateSnapshot> {
  let lastError: unknown;
  for (const url of fawazUrls(date)) {
    try {
      const data = (await getJson(url)) as { date: string; twd: Record<string, number> };
      return {
        rates: pickRates(data.twd, true),
        updatedAt: Date.parse(`${data.date}T00:00:00Z`),
        fetchedAt: Date.now(),
        provider: 'fawazahmed0/exchange-api',
      };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** 依序嘗試各來源，全部失敗才丟出錯誤 */
export async function fetchLatest(): Promise<RateSnapshot> {
  try {
    return await fromErApi();
  } catch {
    return await fromFawaz('latest');
  }
}

export interface HistoryPoint {
  date: string;
  rates: Rates;
}

export async function fetchHistoryDay(date: string): Promise<HistoryPoint> {
  const snap = await fromFawaz(date);
  return { date, rates: snap.rates };
}
