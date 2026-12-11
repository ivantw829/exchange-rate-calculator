export type CurrencyCode = 'TWD' | 'CNY' | 'USD' | 'JPY' | 'EUR';

export interface CurrencyInfo {
  code: CurrencyCode;
  /** 中文名稱，給畫面與螢幕閱讀器使用 */
  name: string;
  /** 口語單位，例如「美元」 */
  unit: string;
  flag: string;
  symbol: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  TWD: { code: 'TWD', name: '新臺幣', unit: '新臺幣', flag: '🇹🇼', symbol: 'NT$' },
  CNY: { code: 'CNY', name: '人民幣', unit: '人民幣', flag: '🇨🇳', symbol: '¥' },
  USD: { code: 'USD', name: '美元', unit: '美元', flag: '🇺🇸', symbol: 'US$' },
  JPY: { code: 'JPY', name: '日圓', unit: '日圓', flag: '🇯🇵', symbol: '¥' },
  EUR: { code: 'EUR', name: '歐元', unit: '歐元', flag: '🇪🇺', symbol: '€' },
};

export const FOREIGN: CurrencyCode[] = ['USD', 'JPY', 'CNY', 'EUR'];
export const ALL_CODES: CurrencyCode[] = ['TWD', ...FOREIGN];

export const QUICK_AMOUNTS = [100, 1000, 5000, 10000, 50000];

export const BOT_RATES_URL = 'https://rate.bot.com.tw/xrt?Lang=zh-TW';
export const SPONSOR_URL = 'https://me.asdtw.org/sponsor';
export const REPO_URL = 'https://github.com/ivantw829/exchange-rate-calculator';

/** 匯率資料多久之後才重新抓取（毫秒） */
export const REFRESH_AFTER_MS = 5 * 60 * 1000;
