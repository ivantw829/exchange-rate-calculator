import { Preferences } from '@capacitor/preferences';
import { isNative } from './platform';

/** 原生 App 用 Capacitor Preferences，網頁用 localStorage */
export async function getItem<T>(key: string): Promise<T | null> {
  try {
    const raw = isNative() ? (await Preferences.get({ key })).value : localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function setItem(key: string, value: unknown): Promise<void> {
  try {
    const raw = JSON.stringify(value);
    if (isNative()) await Preferences.set({ key, value: raw });
    else localStorage.setItem(key, raw);
  } catch {
    // 儲存空間已滿或被停用時，不影響主要功能
  }
}
