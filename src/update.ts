// 檢查 GitHub Releases 上是否有新版 APK。
// App 只在 GitHub 發布，沒有商店自動更新，所以由 App 自己提醒使用者。
import { getItem, setItem } from './storage';

export const RELEASES_API = 'https://api.github.com/repos/ivantw829/exchange-rate-calculator/releases/latest';
export const RELEASES_PAGE = 'https://github.com/ivantw829/exchange-rate-calculator/releases/latest';

/** 自動檢查的間隔，避免頻繁呼叫 GitHub API（未登入每小時 60 次） */
const CHECK_EVERY_MS = 12 * 3600_000;
const STATE_KEY = 'update-v1';

export interface UpdateInfo {
  /** 不含 v 的版本號，例如 1.2.0 */
  version: string;
  /** APK 直接下載連結；找不到 APK 時為 Release 頁面 */
  url: string;
}

interface UpdateState {
  checkedAt: number;
  latest: UpdateInfo | null;
  /** 使用者在橫幅按了關閉的版本，同一版本不再主動提醒 */
  dismissed?: string;
}

export type CheckResult = { status: 'update'; info: UpdateInfo } | { status: 'latest' } | { status: 'error' };

export function parseVersion(v: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** latest 比 current 新時為 true；任一版本格式不正確時為 false */
export function isNewer(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** 從 GitHub API 的 release JSON 取出版本與下載連結 */
export function parseRelease(json: unknown): UpdateInfo | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as { tag_name?: unknown; html_url?: unknown; draft?: unknown; prerelease?: unknown; assets?: unknown };
  if (r.draft || r.prerelease || typeof r.tag_name !== 'string') return null;
  const parsed = parseVersion(r.tag_name);
  if (!parsed) return null;
  const apk = Array.isArray(r.assets)
    ? (r.assets as { name?: unknown; browser_download_url?: unknown }[]).find(
        (a) => typeof a?.name === 'string' && a.name.endsWith('.apk') && typeof a.browser_download_url === 'string',
      )
    : undefined;
  const page = typeof r.html_url === 'string' && r.html_url.startsWith('https://github.com/') ? r.html_url : RELEASES_PAGE;
  const url = apk && String(apk.browser_download_url).startsWith('https://github.com/') ? String(apk.browser_download_url) : page;
  return { version: parsed.join('.'), url };
}

const loadState = async (): Promise<UpdateState> =>
  (await getItem<UpdateState>(STATE_KEY)) ?? { checkedAt: 0, latest: null };

/**
 * 檢查新版本。force 為 false 時，12 小時內沿用上次結果，不重新連線。
 * 連線失敗（離線、被限流）時回傳 error，由呼叫端決定要不要告訴使用者。
 */
export async function checkForUpdate(current: string, force = false): Promise<CheckResult> {
  const state = await loadState();
  let latest = state.latest;
  if (force || Date.now() - state.checkedAt > CHECK_EVERY_MS) {
    try {
      const res = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      latest = parseRelease(await res.json());
      await setItem(STATE_KEY, { ...state, checkedAt: Date.now(), latest });
    } catch {
      return { status: 'error' };
    }
  }
  return latest && isNewer(latest.version, current) ? { status: 'update', info: latest } : { status: 'latest' };
}

export async function isDismissed(version: string): Promise<boolean> {
  return (await loadState()).dismissed === version;
}

export async function dismissVersion(version: string): Promise<void> {
  await setItem(STATE_KEY, { ...(await loadState()), dismissed: version });
}
