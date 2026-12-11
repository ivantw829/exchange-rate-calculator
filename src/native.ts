import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Clipboard } from '@capacitor/clipboard';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { isNative } from './platform';

export async function tapFeedback(): Promise<void> {
  if (!isNative()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* 裝置不支援震動 */
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (isNative()) await Clipboard.write({ string: text });
    else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function openExternal(url: string): Promise<void> {
  if (isNative()) await Browser.open({ url });
  else window.open(url, '_blank', 'noopener,noreferrer');
}

/** 系統列圖示顏色跟著主題（App 採全螢幕 edge-to-edge，背景由網頁本身繪製） */
export async function syncStatusBar(dark: boolean): Promise<void> {
  if (!isNative()) return;
  try {
    await SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
  } catch {
    /* 某些 Android 版本不支援 */
  }
}

/** Android 返回鍵：先關閉開啟中的面板，沒有面板才離開 App */
export function handleBackButton(closeTopDialog: () => boolean): void {
  if (!isNative()) return;
  App.addListener('backButton', () => {
    if (closeTopDialog()) return;
    App.exitApp();
  });
}
