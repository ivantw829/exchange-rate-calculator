import { FOREIGN, type CurrencyCode } from './config';
import { getItem, setItem } from './storage';

export type ThemePref = 'system' | 'light' | 'dark';

/** 色系：預設石墨灰，順序即設定頁的顯示順序 */
export const ACCENTS = [
  { id: 'graphite', label: '石墨灰', swatch: '#3f3f46' },
  { id: 'blue', label: '藍', swatch: '#1d4ed8' },
  { id: 'purple', label: '紫', swatch: '#6d28d9' },
  { id: 'rose', label: '玫瑰', swatch: '#be123c' },
  { id: 'amber', label: '琥珀', swatch: '#d97706' },
] as const;
export type AccentPref = (typeof ACCENTS)[number]['id'];
const isAccent = (v: unknown): v is AccentPref => ACCENTS.some((a) => a.id === v);

export interface Settings {
  theme: ThemePref;
  accent: AccentPref;
  reduceMotion: boolean;
  systemKeyboard: boolean;
  haptics: boolean;
  /** Android 版啟動時到 GitHub 檢查新版本 */
  checkUpdates: boolean;
  order: CurrencyCode[];
}

export interface Session {
  expr: string;
  active: CurrencyCode;
  partner: CurrencyCode;
}

const SETTINGS_KEY = 'settings-v1';
const SESSION_KEY = 'session-v1';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  accent: 'graphite',
  reduceMotion: false,
  systemKeyboard: false,
  haptics: true,
  checkUpdates: true,
  order: [...FOREIGN],
};

export async function loadSettings(): Promise<Settings> {
  const saved = await getItem<Partial<Settings>>(SETTINGS_KEY);
  const merged = { ...DEFAULT_SETTINGS, ...saved };
  if (!isAccent(merged.accent)) merged.accent = DEFAULT_SETTINGS.accent;
  // 確保順序清單完整（未來新增幣別時也不會缺）
  const order = (merged.order ?? []).filter((c) => FOREIGN.includes(c));
  for (const c of FOREIGN) if (!order.includes(c)) order.push(c);
  merged.order = order;
  return merged;
}

export const saveSettings = (s: Settings) => setItem(SETTINGS_KEY, s);

export async function loadSession(): Promise<Session> {
  const saved = await getItem<Session>(SESSION_KEY);
  const valid = (c: unknown): c is CurrencyCode => c === 'TWD' || FOREIGN.includes(c as CurrencyCode);
  return {
    expr: typeof saved?.expr === 'string' ? saved.expr : '1000',
    active: valid(saved?.active) ? saved.active : 'TWD',
    partner: valid(saved?.partner) && saved.partner !== 'TWD' ? saved.partner : 'USD',
  };
}

export const saveSession = (s: Session) => setItem(SESSION_KEY, s);
