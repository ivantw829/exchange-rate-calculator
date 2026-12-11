import './styles/main.css';
import { CURRENCIES, QUICK_AMOUNTS, REFRESH_AFTER_MS, REPO_URL, BOT_RATES_URL, SPONSOR_URL, type CurrencyCode } from './config';
import { applyKey, evaluate, hasOperator, normalizeChar, sanitize, speakExpression, type Key } from './calc/expression';
import { convert, formatExpression, formatMoney, formatRate, toEditable, twdPerUnit } from './calc/convert';
import { fetchLatest, type RateSnapshot } from './rates/providers';
import { loadCachedRates, saveCachedRates } from './rates/cache';
import { loadHistory } from './rates/history';
import { ACCENTS, loadSession, loadSettings, saveSession, saveSettings, type AccentPref, type Session, type Settings, type ThemePref } from './settings';
import { checkForUpdate, dismissVersion, isDismissed, RELEASES_PAGE, type CheckResult } from './update';
import { announce, resetAnnouncement } from './a11y/announcer';
import { copyText, handleBackButton, openExternal, syncStatusBar, tapFeedback } from './native';
import { isNative } from './platform';
import { $, esc, ICONS } from './ui/dom';
import { renderTrend } from './ui/trend';

type Status = 'loading' | 'ok' | 'stale' | 'offline' | 'error';

let settings: Settings;
let session: Session;
let snapshot: RateSnapshot | null = null;
let status: Status = 'loading';
let fresh = false;
let refreshing = false;
let listKey = '';
/** 最近一次檢查更新的結果；null 表示還沒檢查 */
let updateResult: CheckResult | null = null;
let checkingUpdate = false;

const els = {
  amount: $<HTMLInputElement>('amount'),
  inputLabel: $('input-label'),
  inputCurrency: $('input-currency'),
  exprResult: $('expr-result'),
  swap: $<HTMLButtonElement>('swap-btn'),
  quick: $('quick'),
  list: $('currency-list'),
  status: $('status'),
  statusText: $('status-text'),
  refresh: $<HTMLButtonElement>('refresh-btn'),
  settingsBtn: $<HTMLButtonElement>('settings-btn'),
  keypad: $('keypad'),
  toast: $('toast'),
  detail: $<HTMLDialogElement>('detail-dialog'),
  detailTitle: $('detail-title'),
  detailBody: $('detail-body'),
  settingsDialog: $<HTMLDialogElement>('settings-dialog'),
  settingsBody: $('settings-body'),
  botLink: $<HTMLAnchorElement>('bot-link'),
  updateBanner: $('update-banner'),
  updateText: $('update-text'),
  updateDownload: $<HTMLAnchorElement>('update-download'),
  updateDismiss: $<HTMLButtonElement>('update-dismiss'),
};

/* ---------------- 換算 ---------------- */

const unit = (c: CurrencyCode) => CURRENCIES[c].unit;

function inputValue(): number | null {
  return evaluate(session.expr).value;
}

/** 目前輸入列以外要顯示的幣別 */
function listCodes(): CurrencyCode[] {
  return session.active === 'TWD'
    ? settings.order
    : (['TWD', ...settings.order.filter((c) => c !== session.active)] as CurrencyCode[]);
}

function converted(code: CurrencyCode): number | null {
  const v = inputValue();
  if (v === null || !snapshot) return null;
  return convert(v, session.active, code, snapshot.rates);
}

/** 單位匯率說明，一律用「1 外幣 = ? 新臺幣」這種臺灣人最熟悉的寫法 */
function rateLine(code: CurrencyCode): { text: string } {
  if (!snapshot) return { text: '—' };
  const foreign = code === 'TWD' ? session.active : code;
  const r = formatRate(twdPerUnit(foreign, snapshot.rates));
  return { text: `1 ${foreign} = ${r} TWD` };
}

/* ---------------- 畫面 ---------------- */

function renderInput(): void {
  const info = CURRENCIES[session.active];
  els.inputCurrency.innerHTML = `
    <span class="flag" aria-hidden="true">${info.flag}</span>
    <span class="input-code">${info.code}</span>
    <span class="input-name">${info.name}</span>`;
  els.inputLabel.textContent = `輸入${info.name}金額`;

  const shown = formatExpression(session.expr);
  if (els.amount.value !== shown) {
    els.amount.value = shown;
    if (document.activeElement === els.amount) els.amount.setSelectionRange(shown.length, shown.length);
  }
  els.amount.dataset.size = shown.length > 16 ? 's' : shown.length > 11 ? 'm' : '';

  const result = evaluate(session.expr);
  if (result.error) {
    els.exprResult.textContent = result.error;
    els.exprResult.dataset.error = '';
  } else {
    delete els.exprResult.dataset.error;
    els.exprResult.textContent =
      hasOperator(session.expr) && result.value !== null ? `= ${formatMoney(result.value, session.active)}` : '';
  }

  const target = session.active === 'TWD' ? session.partner : 'TWD';
  els.swap.setAttribute('aria-label', `對調換算方向，改為輸入${unit(target)}`);

  els.quick.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    const n = Number(b.dataset.amount);
    b.setAttribute('aria-label', `金額設為 ${n.toLocaleString('zh-TW')} ${info.unit}`);
  });
}

function renderList(): void {
  const codes = listCodes();
  const key = `${session.active}|${codes.join(',')}|${snapshot ? 1 : 0}|${status === 'error'}`;

  if (!snapshot) {
    listKey = key;
    if (status === 'error') {
      els.list.innerHTML = `
        <li class="error-card">
          <p><strong>暫時無法取得匯率。</strong></p>
          <p class="muted">請確認網路連線後再試一次。</p>
          <button type="button" class="btn btn-primary" data-retry>重新取得匯率</button>
        </li>`;
    } else {
      els.list.innerHTML = `<li class="list-empty" aria-busy="true">正在取得最新匯率…</li>`;
    }
    return;
  }

  if (key !== listKey) {
    const focusedCode = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.row')?.dataset.code;
    const focusedMore = (document.activeElement as HTMLElement | null)?.classList.contains('row-more');
    els.list.innerHTML = codes
      .map((code) => {
        const c = CURRENCIES[code];
        const more =
          code === 'TWD'
            ? `<span class="row-more" aria-hidden="true"></span>`
            : `<button type="button" class="row-more" aria-label="${c.name}詳情與近 30 日走勢" aria-haspopup="dialog">${ICONS.chevron}</button>`;
        return `
          <li class="row" data-code="${code}">
            <button type="button" class="row-main" aria-describedby="results-hint">
              <span class="flag" aria-hidden="true">${c.flag}</span>
              <span class="row-names">
                <span class="row-code">${c.code}</span><span class="visually-hidden"> </span>
                <span class="row-name">${c.name}</span><span class="visually-hidden">，</span>
              </span>
              <span class="row-values">
                <span class="row-amount"></span><span class="row-unit visually-hidden"></span>
                <span class="row-rate"></span>
              </span>
            </button>
            ${more}
          </li>`;
      })
      .join('');
    listKey = key;
    if (focusedCode) {
      const row = els.list.querySelector<HTMLElement>(`.row[data-code="${focusedCode}"]`);
      (row?.querySelector<HTMLElement>(focusedMore ? '.row-more' : '.row-main') ?? els.amount).focus();
    }
  }

  els.list.querySelectorAll<HTMLElement>('.row').forEach((row) => {
    const code = row.dataset.code as CurrencyCode;
    const value = converted(code);
    row.querySelector('.row-amount')!.textContent = value === null ? '—' : formatMoney(value, code);
    row.querySelector('.row-rate')!.textContent = rateLine(code).text;
    row.querySelector('.row-unit')!.textContent = ` ${unit(code)}，匯率 `;
  });
}

const timeFmt = new Intl.DateTimeFormat('zh-TW', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Taipei',
});

function renderStatus(): void {
  els.status.dataset.state = status;
  const when = snapshot ? timeFmt.format(snapshot.updatedAt) : '';
  const text: Record<Status, string> = {
    loading: snapshot ? `正在更新匯率…（目前顯示 ${when} 的資料）` : '正在取得最新匯率…',
    ok: `中間價・${when} 更新`,
    stale: `資料時間 ${when}（來源尚未更新）`,
    offline: `離線中・顯示 ${when} 的資料`,
    error: '無法取得匯率，請檢查網路',
  };
  els.statusText.textContent = text[status];
  els.refresh.setAttribute('aria-busy', String(refreshing));
}

function render(): void {
  renderInput();
  renderList();
  renderStatus();
}

/* ---------------- 播報 ---------------- */

function summaryForSpeech(): string {
  const v = inputValue();
  if (v === null) return evaluate(session.expr).error ?? '';
  if (!snapshot) return '';
  const head = hasOperator(session.expr)
    ? `${speakExpression(session.expr)}，等於 ${formatMoney(v, session.active)} ${unit(session.active)}`
    : `${formatMoney(v, session.active)} ${unit(session.active)}`;
  const parts = listCodes().map((c) => `${formatMoney(converted(c) ?? 0, c)} ${unit(c)}`);
  return `${head}，可換 ${parts.join('、')}`;
}

let saveTimer: number | undefined;
function changed(speak = true): void {
  render();
  if (speak) announce(summaryForSpeech(), 900);
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => saveSession(session), 400);
}

/* ---------------- 操作 ---------------- */

function press(key: Key | '=' | 'swap'): void {
  if (settings.haptics) void tapFeedback();
  if (key === 'swap') return swap();
  if (key === '=') {
    const r = evaluate(session.expr);
    if (r.value === null) {
      announce(r.error ?? '算式格式不正確');
      return;
    }
    session.expr = String(Math.round(r.value * 1e4) / 1e4);
    fresh = true;
    return changed();
  }
  session.expr = applyKey(session.expr, key, fresh);
  fresh = false;
  changed();
}

function swap(): void {
  const to = session.active === 'TWD' ? session.partner : 'TWD';
  session.active = to;
  fresh = false;
  changed(false);
  const other = to === 'TWD' ? session.partner : 'TWD';
  announce(`已對調，現在輸入${unit(to)}，換算成${unit(other)}等貨幣。${summaryForSpeech()}`);
}

function selectCurrency(code: CurrencyCode): void {
  const value = converted(code);
  session.expr = value === null ? '' : toEditable(value, code);
  session.active = code;
  if (code !== 'TWD') session.partner = code;
  fresh = true;
  changed(false);
  els.amount.focus({ preventScroll: true });
  els.amount.scrollIntoView({ block: 'nearest', behavior: settings.reduceMotion ? 'auto' : 'smooth' });
  announce(`已改用${unit(code)}輸入。${summaryForSpeech()}`, 300);
}

function setAmount(n: number): void {
  session.expr = String(n);
  fresh = true;
  changed();
}

let toastTimer: number | undefined;
function toast(msg: string): void {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), 2400);
}

/* ---------------- 匯率資料 ---------------- */

const freshness = (s: RateSnapshot): Status => (Date.now() - s.updatedAt > 36 * 3600_000 ? 'stale' : 'ok');

const RETRY_DELAYS = [3000, 10_000, 30_000];
let retryCount = 0;

async function refresh(force: boolean, silent = false): Promise<void> {
  if (refreshing) return;
  if (!force && snapshot && Date.now() - snapshot.fetchedAt < REFRESH_AFTER_MS) return;
  refreshing = true;
  if (!snapshot || force) status = 'loading';
  render();
  try {
    snapshot = await fetchLatest();
    await saveCachedRates(snapshot);
    status = freshness(snapshot);
    if (force && !silent) toast('匯率已更新');
    retryCount = 0;
  } catch {
    status = snapshot ? 'offline' : 'error';
    if (force && !silent) toast(snapshot ? '無法連線，先顯示上次的資料' : '無法取得匯率');
    // 剛開機或剛連上網路時常常第一次會失敗，自動再試幾次
    if (retryCount < RETRY_DELAYS.length) window.setTimeout(() => void refresh(true, true), RETRY_DELAYS[retryCount++]);
  } finally {
    refreshing = false;
    listKey = '';
    render();
  }
}

/* ---------------- 鍵盤 ---------------- */

interface KeyDef {
  key: Key | '=' | 'swap';
  label: string;
  aria: string;
  cls?: string;
}

const KEYS: KeyDef[] = [
  { key: 'clear', label: 'AC', aria: 'AC 全部清除', cls: 'key-fn' },
  { key: 'back', label: ICONS.back, aria: '刪除一位', cls: 'key-fn' },
  {
    key: 'swap',
    label: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg>',
    aria: '對調換算方向',
    cls: 'key-fn',
  },
  { key: '÷', label: '÷', aria: '除', cls: 'key-op' },
  { key: '7', label: '7', aria: '7' },
  { key: '8', label: '8', aria: '8' },
  { key: '9', label: '9', aria: '9' },
  { key: '×', label: '×', aria: '乘', cls: 'key-op' },
  { key: '4', label: '4', aria: '4' },
  { key: '5', label: '5', aria: '5' },
  { key: '6', label: '6', aria: '6' },
  { key: '−', label: '−', aria: '減', cls: 'key-op' },
  { key: '1', label: '1', aria: '1' },
  { key: '2', label: '2', aria: '2' },
  { key: '3', label: '3', aria: '3' },
  { key: '+', label: '+', aria: '加', cls: 'key-op' },
  { key: '00', label: '00', aria: '00' },
  { key: '0', label: '0', aria: '0' },
  { key: '.', label: '.', aria: '小數點' },
  { key: '=', label: '=', aria: '等於', cls: 'key-eq' },
];

function buildKeypad(): void {
  els.keypad.innerHTML = KEYS.map(
    (k) =>
      `<button type="button" class="key ${k.cls ?? ''}" data-key="${esc(k.key)}" aria-label="${esc(k.aria)}">${k.label}</button>`,
  ).join('');
  // pointerdown 讓按鍵反應更即時，同時保留 click 給鍵盤與螢幕閱讀器使用者
  els.keypad.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-key]');
    if (btn) press(btn.dataset.key as KeyDef['key']);
  });
}

function buildQuick(): void {
  els.quick.innerHTML = QUICK_AMOUNTS.map(
    (n) => `<button type="button" class="chip" data-amount="${n}">${n.toLocaleString('zh-TW')}</button>`,
  ).join('');
  els.quick.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-amount]');
    if (btn) setAmount(Number(btn.dataset.amount));
  });
}

function keyFromEvent(e: KeyboardEvent): KeyDef['key'] | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.key === 'Enter' || e.key === '=') return '=';
  if (e.key === 'Backspace') return 'back';
  if (e.key === 'Delete') return 'clear';
  if (e.key === 'Escape') return session.expr ? 'clear' : null;
  const ch = e.key.length === 1 ? normalizeChar(e.key) : null;
  return (ch as Key | null) ?? null;
}

function bindInput(): void {
  const input = els.amount;

  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const k = keyFromEvent(e);
    if (k) {
      e.preventDefault();
      press(k);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); // 其他字元一律不接受
    }
  });

  // 手機系統鍵盤（keydown 拿不到正確字元時）
  input.addEventListener('beforeinput', (e) => {
    const ev = e as InputEvent;
    if (ev.inputType === 'insertFromPaste' || ev.inputType === 'insertFromDrop') return;
    ev.preventDefault();
    if (ev.inputType.startsWith('delete')) press(ev.inputType === 'deleteContentBackward' ? 'back' : 'clear');
    else if (ev.data) for (const raw of ev.data) {
      const ch = normalizeChar(raw);
      if (ch) press(ch as Key);
    }
  });

  input.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = e.clipboardData?.getData('text') ?? '';
    const expr = sanitize(text);
    if (!expr) return toast('貼上的內容不是數字');
    session.expr = expr;
    fresh = false;
    changed();
  });

  // 保險：若瀏覽器不支援攔截 beforeinput，就整段重新清理
  input.addEventListener('input', () => {
    session.expr = sanitize(input.value);
    changed();
  });

  input.addEventListener('focus', () => {
    const len = input.value.length;
    requestAnimationFrame(() => input.setSelectionRange(len, len));
  });

  // 焦點不在任何控制項上時，直接打字也能輸入
  document.addEventListener('keydown', (e) => {
    if (document.activeElement !== document.body) return;
    if (document.querySelector('dialog[open]')) return;
    const k = keyFromEvent(e);
    if (!k) return;
    e.preventDefault();
    input.focus({ preventScroll: true });
    press(k);
  });
}

/* ---------------- 詳情面板 ---------------- */

let dialogOpener: HTMLElement | null = null;

function openDialog(dialog: HTMLDialogElement): void {
  dialogOpener = document.activeElement as HTMLElement | null;
  dialog.showModal();
}

function setupDialog(dialog: HTMLDialogElement): void {
  dialog.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === dialog || t.closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    const target = dialogOpener && document.contains(dialogOpener) ? dialogOpener : els.amount;
    target.focus({ preventScroll: true });
    dialogOpener = null;
  });
}

function openDetail(code: CurrencyCode): void {
  if (!snapshot) return;
  const c = CURRENCIES[code];
  els.detailTitle.innerHTML = `<span aria-hidden="true">${c.flag}</span> ${c.name} ${c.code}`;
  const perUnit = twdPerUnit(code, snapshot.rates);
  const value = converted(code);
  const from = inputValue();
  const copyLine =
    value !== null && from !== null
      ? `${formatMoney(from, session.active)} ${unit(session.active)} = ${formatMoney(value, code)} ${c.unit}`
      : '';

  els.detailBody.innerHTML = `
    <section>
      <div class="rate-hero">
        <span class="muted">國際中間價</span>
        <strong>1 ${code} = ${formatRate(perUnit)} TWD</strong>
        <span class="muted num">1 TWD = ${formatRate(snapshot.rates[code])} ${code}</span>
      </div>
      ${copyLine ? `<p class="trend-summary num">${esc(copyLine)}</p>` : ''}
      <div class="detail-actions">
        <button type="button" class="btn btn-primary" data-act="use">改用${c.name}輸入</button>
        ${copyLine ? `<button type="button" class="btn btn-secondary" data-act="copy">${ICONS.copy}複製換算結果</button>` : ''}
      </div>
    </section>
    <section aria-labelledby="trend-title">
      <h3 id="trend-title">近 30 日走勢</h3>
      <div id="trend-slot" aria-live="polite"><p class="muted">正在載入歷史資料…</p></div>
    </section>`;

  els.detailBody.onclick = async (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'use') {
      els.detail.close();
      selectCurrency(code);
    } else if (act === 'copy') {
      const ok = await copyText(copyLine);
      toast(ok ? '已複製換算結果' : '無法複製，請手動選取');
    }
  };

  openDialog(els.detail);

  loadHistory()
    .then((points) => {
      const slot = document.getElementById('trend-slot');
      if (slot && els.detail.open) slot.innerHTML = renderTrend(code, points, `trend-${code}`);
    })
    .catch(() => {
      const slot = document.getElementById('trend-slot');
      if (slot) slot.innerHTML = '<p class="muted">暫時無法取得歷史資料，請連上網路後再試一次。</p>';
    });
}

/* ---------------- 檢查更新 ---------------- */

/** 原生 App 才需要自己檢查更新；網頁版由 Service Worker 自動更新。e2e 測試可用旗標強制開啟 */
const updatesSupported = () => isNative() || (window as { __E2E_UPDATES__?: boolean }).__E2E_UPDATES__ === true;

function updateSection(): string {
  let line = '';
  if (checkingUpdate) line = '正在檢查新版本…';
  else if (updateResult?.status === 'update')
    line = `有新版本 ${esc(updateResult.info.version)}。<a href="${esc(updateResult.info.url)}" target="_blank" rel="noopener noreferrer">下載新版<span class="visually-hidden">（另開視窗）</span></a>`;
  else if (updateResult?.status === 'latest') line = '已是最新版本。';
  else if (updateResult?.status === 'error') line = '無法連線到 GitHub，請稍後再試。';
  return `
      <div class="update-check">
        <p class="muted" id="update-line">${line}</p>
        <button type="button" class="btn btn-secondary" data-check-update ${checkingUpdate ? 'disabled' : ''}>檢查更新</button>
        <p><a href="${RELEASES_PAGE}" target="_blank" rel="noopener noreferrer">查看所有版本與更新說明<span class="visually-hidden">（另開視窗）</span></a></p>
      </div>`;
}

async function showUpdateBanner(): Promise<void> {
  if (updateResult?.status !== 'update') return;
  const { version, url } = updateResult.info;
  if (await isDismissed(version)) return;
  els.updateText.textContent = `有新版本 ${version}`;
  els.updateDownload.href = url;
  els.updateBanner.hidden = false;
  announce(`有新版本 ${version} 可以下載`, 1500);
}

async function autoCheckUpdate(): Promise<void> {
  if (!updatesSupported() || !settings.checkUpdates) return;
  updateResult = await checkForUpdate(__APP_VERSION__);
  await showUpdateBanner();
}

async function manualCheckUpdate(): Promise<void> {
  if (checkingUpdate) return;
  checkingUpdate = true;
  refreshUpdateSection();
  updateResult = await checkForUpdate(__APP_VERSION__, true);
  checkingUpdate = false;
  refreshUpdateSection();
  const msg =
    updateResult.status === 'update'
      ? `有新版本 ${updateResult.info.version}`
      : updateResult.status === 'latest'
        ? '已是最新版本'
        : '無法連線到 GitHub，請稍後再試';
  toast(msg);
  announce(msg);
  els.settingsBody.querySelector<HTMLButtonElement>('[data-check-update]')?.focus();
}

/** 只重畫設定頁的更新區塊，不打斷其他區塊的焦點 */
function refreshUpdateSection(): void {
  const box = els.settingsBody.querySelector('.update-check');
  if (box) box.outerHTML = updateSection();
}

function bindUpdateBanner(): void {
  els.updateDismiss.addEventListener('click', () => {
    if (updateResult?.status === 'update') void dismissVersion(updateResult.info.version);
    els.updateBanner.hidden = true;
    announce('已關閉更新提醒，可以在設定裡再次檢查更新');
    els.settingsBtn.focus();
  });
}

/* ---------------- 設定面板 ---------------- */

function renderSettings(): void {
  const themeOpt = (v: ThemePref, label: string) =>
    `<label><input type="radio" name="theme" value="${v}" ${settings.theme === v ? 'checked' : ''} />${label}</label>`;
  const sw = (name: keyof Settings, title: string, desc: string) => `
    <label class="switch-row">
      <span class="switch-text"><span>${title}</span><small>${desc}</small></span>
      <input type="checkbox" class="switch" role="switch" name="${name}" ${settings[name] ? 'checked' : ''} />
    </label>`;
  const accentOpt = (a: (typeof ACCENTS)[number]) => `
    <label class="swatch">
      <input type="radio" name="accent" value="${a.id}" ${settings.accent === a.id ? 'checked' : ''} />
      <span class="swatch-dot" style="--swatch: ${a.swatch}" aria-hidden="true"></span>
      <span class="swatch-label">${a.label}</span>
    </label>`;
  const order = settings.order
    .map((code, i) => {
      const c = CURRENCIES[code];
      return `
      <li data-code="${code}">
        <span class="flag" aria-hidden="true">${c.flag}</span>
        <span class="order-name">${c.name}</span>
        <button type="button" class="icon-btn" data-move="-1" aria-label="上移${c.name}" ${i === 0 ? 'disabled' : ''}>${ICONS.up}</button>
        <button type="button" class="icon-btn" data-move="1" aria-label="下移${c.name}" ${i === settings.order.length - 1 ? 'disabled' : ''}>${ICONS.down}</button>
      </li>`;
    })
    .join('');

  els.settingsBody.innerHTML = `
    <section>
      <fieldset class="option-group">
        <legend>外觀</legend>
        <div class="segmented">${themeOpt('system', '跟隨系統')}${themeOpt('light', '淺色')}${themeOpt('dark', '深色')}</div>
      </fieldset>
      <fieldset class="option-group">
        <legend>色系</legend>
        <div class="swatches">${ACCENTS.map(accentOpt).join('')}</div>
      </fieldset>
    </section>
    <section>
      <h3>使用方式</h3>
      ${sw('reduceMotion', '減少動態效果', '關閉動畫與轉場效果')}
      ${sw('systemKeyboard', '使用系統鍵盤', '隱藏計算鍵盤，改用手機內建的數字鍵盤')}
      ${isNative() ? sw('haptics', '按鍵震動', '按下計算鍵盤時輕微震動') : ''}
      ${updatesSupported() ? sw('checkUpdates', '自動檢查更新', '開啟 App 時到 GitHub 查看有沒有新版本') : ''}
    </section>
    <section aria-labelledby="order-title">
      <h3 id="order-title">貨幣順序</h3>
      <ul class="order-list">${order}</ul>
    </section>
    <section class="about" aria-labelledby="about-title">
      <h3 id="about-title">關於</h3>
      <p class="muted">匯率資料：國際中間價，來源為 ExchangeRate-API（open.er-api.com），備援來源為 fawazahmed0/exchange-api，大約每天更新一次。${snapshot ? `目前資料來自 ${esc(snapshot.provider)}。` : ''}換匯請以銀行實際牌告為準。</p>
      <p class="muted">隱私：沒有廣告、不追蹤、不收集任何個人資料。設定只儲存在你的裝置上，只會連線到上述匯率來源${updatesSupported() ? '，以及到 GitHub 檢查新版本（可在上方關閉）' : ''}。</p>
      <p class="muted">版本 ${__APP_VERSION__}・MIT 授權開放原始碼</p>
      ${updatesSupported() ? updateSection() : ''}
      <p><a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" data-external>在 GitHub 查看原始碼<span class="visually-hidden">（另開視窗）</span></a></p>
      <div class="sponsor">
        <p>這個 App 免費、沒有廣告。如果它幫上了你的忙，歡迎贊助作者，支持持續維護。</p>
        <a class="btn btn-primary" href="${SPONSOR_URL}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>
          贊助作者<span class="visually-hidden">（另開視窗）</span>
        </a>
      </div>
    </section>`;
}

function bindSettings(): void {
  els.settingsBtn.addEventListener('click', () => {
    renderSettings();
    openDialog(els.settingsDialog);
  });

  els.settingsBody.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'theme') settings.theme = t.value as ThemePref;
    else if (t.name === 'accent') {
      settings.accent = t.value as AccentPref;
      announce(`已換成${ACCENTS.find((a) => a.id === settings.accent)!.label}色系`);
    } else if (t.name === 'reduceMotion' || t.name === 'systemKeyboard' || t.name === 'haptics' || t.name === 'checkUpdates')
      settings[t.name] = t.checked;
    applySettings();
    void saveSettings(settings);
  });

  els.settingsBody.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-check-update]')) return void manualCheckUpdate();
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-move]');
    if (!btn) return;
    const code = btn.closest<HTMLElement>('li')!.dataset.code as CurrencyCode;
    const dir = Number(btn.dataset.move);
    const i = settings.order.indexOf(code);
    const j = i + dir;
    if (j < 0 || j >= settings.order.length) return;
    [settings.order[i], settings.order[j]] = [settings.order[j], settings.order[i]];
    void saveSettings(settings);
    renderSettings();
    listKey = '';
    render();
    // 焦點留在同一個貨幣的按鈕上；若該方向已到底，改到另一個方向
    const li = els.settingsBody.querySelector<HTMLElement>(`li[data-code="${code}"]`)!;
    const same = li.querySelector<HTMLButtonElement>(`[data-move="${dir}"]`)!;
    (same.disabled ? li.querySelector<HTMLButtonElement>(`[data-move="${-dir}"]`)! : same).focus();
    announce(`${CURRENCIES[code].name}已移到第 ${j + 1} 位`);
  });
}

/* ---------------- 主題與設定套用 ---------------- */

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applySettings(): void {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && darkQuery.matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.accent = settings.accent;
  if (settings.reduceMotion) root.dataset.reduceMotion = '';
  else delete root.dataset.reduceMotion;

  const bg = dark ? '#0F0F11' : '#F5F5F5';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = bg;
  document.head.append(meta);
  void syncStatusBar(dark);

  els.amount.inputMode = settings.systemKeyboard ? 'decimal' : 'none';
  els.keypad.hidden = settings.systemKeyboard;
  checkKeypadFit();
}

/** 字型放大或螢幕很矮時，固定在底部的鍵盤會遮住內容，這時改成跟著頁面捲動 */
function checkKeypadFit(): void {
  els.keypad.classList.toggle('unstick', els.keypad.offsetHeight > window.innerHeight * 0.5);
}

/* ---------------- 下拉重新整理 ---------------- */

function bindPullToRefresh(): void {
  let startY: number | null = null;
  document.addEventListener(
    'touchstart',
    (e) => {
      const t = e.target as HTMLElement;
      startY = window.scrollY <= 0 && !t.closest('.keypad, dialog') ? e.touches[0].clientY : null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    (e) => {
      if (startY === null) return;
      const dy = e.changedTouches[0].clientY - startY;
      startY = null;
      if (dy > 90 && window.scrollY <= 0) void refresh(true);
    },
    { passive: true },
  );
}

/* ---------------- 啟動 ---------------- */

async function init(): Promise<void> {
  [settings, session, snapshot] = await Promise.all([loadSettings(), loadSession(), loadCachedRates()]);
  if (snapshot) status = 'offline';

  buildKeypad();
  buildQuick();
  bindInput();
  bindSettings();
  bindUpdateBanner();
  setupDialog(els.detail);
  setupDialog(els.settingsDialog);
  applySettings();
  darkQuery.addEventListener('change', applySettings);
  window.addEventListener('resize', checkKeypadFit);

  els.swap.addEventListener('click', swap);
  els.refresh.addEventListener('click', () => void refresh(true));
  els.list.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-retry]')) return void refresh(true);
    const row = t.closest<HTMLElement>('.row');
    if (!row) return;
    const code = row.dataset.code as CurrencyCode;
    if (t.closest('.row-more')) openDetail(code);
    else if (t.closest('.row-main')) selectCurrency(code);
  });

  // App 內用系統瀏覽器開外部連結
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[target="_blank"]');
    if (a && isNative()) {
      e.preventDefault();
      void openExternal(a.href);
    }
  });
  els.botLink.href = BOT_RATES_URL;

  handleBackButton(() => {
    const open = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (open) open.close();
    return !!open;
  });

  bindPullToRefresh();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh(false);
  });
  window.addEventListener('online', () => void refresh(true));

  render();
  resetAnnouncement();
  await refresh(false);
  if (snapshot && status === 'offline' && navigator.onLine) status = freshness(snapshot);
  render();
  void autoCheckUpdate();
}

void init();

if (!isNative() && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}
