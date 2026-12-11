import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkForUpdate, isNewer, parseRelease, parseVersion, RELEASES_PAGE } from '../../src/update';

const release = (tag: string, extra: Record<string, unknown> = {}) => ({
  tag_name: tag,
  html_url: `https://github.com/ivantw829/exchange-rate-calculator/releases/tag/${tag}`,
  draft: false,
  prerelease: false,
  assets: [
    { name: 'notes.txt', browser_download_url: 'https://github.com/x/notes.txt' },
    { name: `exchange-rate-calculator-${tag}.apk`, browser_download_url: `https://github.com/ivantw829/exchange-rate-calculator/releases/download/${tag}/app.apk` },
  ],
  ...extra,
});

describe('版本比較', () => {
  it('解析 v 開頭與不含 v 的版本號', () => {
    expect(parseVersion('v1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersion('1.10.0')).toEqual([1, 10, 0]);
    expect(parseVersion('1.2')).toBeNull();
    expect(parseVersion('v1.2.3-beta')).toBeNull();
  });

  it('逐段以數字比較', () => {
    expect(isNewer('v1.1.0', '1.0.0')).toBe(true);
    expect(isNewer('1.10.0', '1.9.9')).toBe(true);
    expect(isNewer('2.0.0', '1.99.99')).toBe(true);
    expect(isNewer('1.0.0', '1.0.0')).toBe(false);
    expect(isNewer('1.0.0', '1.0.1')).toBe(false);
    expect(isNewer('nightly', '1.0.0')).toBe(false);
  });
});

describe('parseRelease', () => {
  it('優先使用 APK 下載連結', () => {
    expect(parseRelease(release('v1.2.0'))).toEqual({
      version: '1.2.0',
      url: 'https://github.com/ivantw829/exchange-rate-calculator/releases/download/v1.2.0/app.apk',
    });
  });

  it('沒有 APK 時改開 Release 頁面', () => {
    expect(parseRelease(release('v1.2.0', { assets: [] }))?.url).toBe(
      'https://github.com/ivantw829/exchange-rate-calculator/releases/tag/v1.2.0',
    );
  });

  it('不接受 GitHub 以外的連結', () => {
    const r = release('v1.2.0', {
      html_url: 'https://evil.example/',
      assets: [{ name: 'a.apk', browser_download_url: 'https://evil.example/a.apk' }],
    });
    expect(parseRelease(r)?.url).toBe(RELEASES_PAGE);
  });

  it('忽略草稿、預先發行與格式不符的版本', () => {
    expect(parseRelease(release('v1.2.0', { draft: true }))).toBeNull();
    expect(parseRelease(release('v1.2.0', { prerelease: true }))).toBeNull();
    expect(parseRelease(release('latest'))).toBeNull();
    expect(parseRelease(null)).toBeNull();
    expect(parseRelease({ message: 'API rate limit exceeded' })).toBeNull();
  });
});

describe('checkForUpdate', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const respond = (body: unknown, ok = true) =>
    vi.fn(() => Promise.resolve({ ok, status: ok ? 200 : 403, json: () => Promise.resolve(body) }));

  it('有新版本時回傳版本與連結', async () => {
    vi.stubGlobal('fetch', respond(release('v1.2.0')));
    const r = await checkForUpdate('1.1.0');
    expect(r).toEqual({ status: 'update', info: expect.objectContaining({ version: '1.2.0' }) });
  });

  it('已是最新版本', async () => {
    vi.stubGlobal('fetch', respond(release('v1.1.0')));
    expect(await checkForUpdate('1.1.0')).toEqual({ status: 'latest' });
  });

  it('12 小時內不重複連線，強制檢查時才重新連線', async () => {
    const fetch = respond(release('v1.2.0'));
    vi.stubGlobal('fetch', fetch);
    await checkForUpdate('1.1.0');
    expect((await checkForUpdate('1.1.0')).status).toBe('update');
    expect(fetch).toHaveBeenCalledTimes(1);
    await checkForUpdate('1.1.0', true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('被限流或離線時回傳 error', async () => {
    vi.stubGlobal('fetch', respond({ message: 'rate limited' }, false));
    expect(await checkForUpdate('1.1.0')).toEqual({ status: 'error' });
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    expect(await checkForUpdate('1.1.0', true)).toEqual({ status: 'error' });
  });
});
