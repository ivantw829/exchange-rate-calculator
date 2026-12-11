import { getItem, setItem } from '../storage';
import { fetchHistoryDay, type HistoryPoint } from './providers';

const KEY = 'history-v1';
const DAYS = 30;
const STEP = 3;

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** 近 30 日、每 3 天一個點的匯率。過去的資料不會變動，所以永久快取 */
export async function loadHistory(): Promise<HistoryPoint[]> {
  const cache = (await getItem<Record<string, HistoryPoint>>(KEY)) ?? {};
  const today = new Date();
  const dates: string[] = [];
  for (let back = DAYS; back >= 1; back -= STEP) {
    dates.push(isoDate(new Date(today.getTime() - back * 86_400_000)));
  }
  dates.push(isoDate(new Date(today.getTime() - 86_400_000)));
  const unique = [...new Set(dates)];

  const missing = unique.filter((d) => !cache[d]);
  const results = await Promise.allSettled(missing.map((d) => fetchHistoryDay(d)));
  results.forEach((r) => {
    if (r.status === 'fulfilled') cache[r.value.date] = r.value;
  });

  // 只保留最近 60 天，避免快取無限長大
  const cutoff = isoDate(new Date(today.getTime() - 60 * 86_400_000));
  for (const d of Object.keys(cache)) if (d < cutoff) delete cache[d];
  await setItem(KEY, cache);

  return unique.filter((d) => cache[d]).map((d) => cache[d]);
}
