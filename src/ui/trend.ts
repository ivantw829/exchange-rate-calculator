import { CURRENCIES, type CurrencyCode } from '../config';
import { formatRate, twdPerUnit } from '../calc/convert';
import type { HistoryPoint } from '../rates/providers';
import { esc } from './dom';

const W = 320;
const H = 140;
const PAD = { t: 18, r: 12, b: 24, l: 12 };

const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${Number(m)}/${Number(d)}`;
};

/** 產生近 30 日走勢：SVG 圖、文字摘要與可展開的資料表 */
export function renderTrend(code: CurrencyCode, points: HistoryPoint[], idPrefix: string): string {
  const info = CURRENCIES[code];
  if (points.length < 2) {
    return `<p class="muted">暫時無法取得歷史資料，請連上網路後再試一次。</p>`;
  }
  const values = points.map((p) => twdPerUnit(code, p.rates));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || max * 0.001 || 1;
  const x = (i: number) => PAD.l + (i / (values.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - min) / span) * (H - PAD.t - PAD.b);

  const line = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `M${x(0)},${H - PAD.b} L${line.replace(/ /g, ' L')} L${x(values.length - 1)},${H - PAD.b} Z`;
  const first = values[0];
  const last = values[values.length - 1];
  const change = ((last - first) / first) * 100;
  const dir = change > 0.005 ? 'up' : change < -0.005 ? 'down' : 'flat';
  const dirText =
    dir === 'up'
      ? `<span class="trend-up">▲ 上升 ${change.toFixed(2)}%</span>（${info.unit}變貴）`
      : dir === 'down'
        ? `<span class="trend-down">▼ 下跌 ${Math.abs(change).toFixed(2)}%</span>（${info.unit}變便宜）`
        : '持平';
  const summary = `近 30 日 1 ${info.unit}兌新臺幣，最高 ${formatRate(max)}、最低 ${formatRate(min)}，最新 ${formatRate(last)}，與 ${shortDate(points[0].date)} 相比`;
  const summaryId = `${idPrefix}-summary`;

  const rows = points
    .map((p, i) => `<tr><td>${esc(shortDate(p.date))}</td><td>${formatRate(values[i])}</td></tr>`)
    .reverse()
    .join('');

  return `
    <figure class="trend-figure">
      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${summaryId}">
        <line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${PAD.t}" y2="${PAD.t}" />
        <line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${H - PAD.b}" y2="${H - PAD.b}" />
        <path class="area" d="${area}" />
        <polyline class="line" points="${line}" />
        <circle class="dot" cx="${x(values.length - 1)}" cy="${y(last)}" r="4.5" />
        <text x="${W - PAD.r}" y="${PAD.t - 2}" text-anchor="end">${formatRate(max)}</text>
        <text x="${W - PAD.r}" y="${H - PAD.b - 4}" text-anchor="end">${formatRate(min)}</text>
        <text x="${PAD.l}" y="${H - 6}">${esc(shortDate(points[0].date))}</text>
        <text x="${W - PAD.r}" y="${H - 6}" text-anchor="end">${esc(shortDate(points[points.length - 1].date))}</text>
      </svg>
      <figcaption class="trend-summary" id="${summaryId}">${summary} ${dirText}。</figcaption>
    </figure>
    <details class="data-table">
      <summary>查看每日數據表</summary>
      <table>
        <caption class="visually-hidden">近 30 日 1 ${esc(info.unit)}兌新臺幣匯率</caption>
        <thead><tr><th scope="col">日期</th><th scope="col">1 ${esc(code)} 兌 TWD</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </details>`;
}
