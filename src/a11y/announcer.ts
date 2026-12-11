/** 透過 aria-live 區域通知螢幕閱讀器。debounce 可避免每按一個鍵就打斷使用者 */
const region = () => document.getElementById('announcer');

let timer: number | undefined;
let last = '';

export function announce(text: string, delay = 0): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const el = region();
    if (!el || text === last) return;
    last = text;
    // 先清空再寫入，確保相同內容也會再念一次
    el.textContent = '';
    window.setTimeout(() => (el.textContent = text), 50);
  }, delay);
}

export function resetAnnouncement(): void {
  last = '';
}
