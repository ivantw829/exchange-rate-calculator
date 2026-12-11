import { FOREIGN, type CurrencyCode } from './config';
import { getItem, setItem } from './storage';

export type ThemePref = 'system' | 'light' | 'dark';

export interface Settings {
  theme: ThemePref;
  reduceMotion: boolean;
  systemKeyboard: boolean;
  haptics: boolean;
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
  reduceMotion: false,
  systemKeyboard: false,
  haptics: true,
  order: [...FOREIGN],
};

export async function loadSettings(): Promise<Settings> {
  const saved = await getItem<Partial<Settings>>(SETTINGS_KEY);
  const merged = { ...DEFAULT_SETTINGS, ...saved };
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
