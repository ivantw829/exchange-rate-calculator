import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLatest } from '../../src/rates/providers';

afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });

describe('fetchLatest', () => {
  it('使用主來源', async () => {
    vi.stubGlobal('fetch', vi.fn(() =>
      json({ result: 'success', time_last_update_unix: 1_800_000_000, rates: { USD: 0.031, JPY: 4.8, CNY: 0.22, EUR: 0.027 } }),
    ));
    const s = await fetchLatest();
    expect(s.provider).toBe('ExchangeRate-API');
    expect(s.rates.USD).toBe(0.031);
    expect(s.updatedAt).toBe(1_800_000_000_000);
  });

  it('主來源失敗時改用備援', async () => {
    const fetch = vi.fn((url: string) =>
      url.includes('er-api') ? json({}, false) : json({ date: '2026-12-10', twd: { usd: 0.03, jpy: 4.9, cny: 0.21, eur: 0.026 } }),
    );
    vi.stubGlobal('fetch', fetch);
    const s = await fetchLatest();
    expect(s.provider).toBe('fawazahmed0/exchange-api');
    expect(s.rates.JPY).toBe(4.9);
  });

  it('缺少幣別時視為失敗', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json({ result: 'success', time_last_update_unix: 1, rates: { USD: 0.03 } })));
    await expect(fetchLatest()).rejects.toThrow();
  });
});
