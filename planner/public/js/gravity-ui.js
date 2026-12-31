import { usageShares } from './gravity-shares.js';
// All dynamic strings enter the DOM as text, including model output.
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
export const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US') : '—');
export const dateTime = (n) =>
  n
    ? new Date(n).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';
export const localTime = (n) =>
  n ? new Date(n).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
export const sumTokens = (a) =>
  (a || []).reduce((n, c) => n + (Number.isFinite(c.totalTokens) ? c.totalTokens : 0), 0);
export const tokenLabel = (calls) => {
  const measured = calls.filter((c) => Number.isFinite(c.totalTokens));
  if (measured.length === 0 && calls.length) return '—';
  return (measured.length === calls.length ? '' : '≥') + fmt(sumTokens(measured));
};
export const pretty = (str) =>
  String(str || '')
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase());
export const costText = (estimates) =>
  Object.entries(estimates || {})
    .filter(([, n]) => n > 0)
    .map(
      ([k, n]) =>
        (({ claude: 'Claude', gemini: 'Gemini', gpt: 'GPT', probe: 'Plan check' })[k] || 'Other') +
        ' ~' +
        fmt(n),
    )
    .join(' · ');
export const numTotal = (estimates) =>
  Object.values(estimates || {}).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
const paths = {
  desk: '<circle cx="12" cy="12" r="8.8"/><circle cx="12" cy="12" r="3.1"/><path d="M14.5 10 20 4"/>',
  office:
    '<rect x="9" y="3" width="6" height="6" rx="1.4"/><rect x="2" y="15" width="6" height="6" rx="1.4"/><rect x="16" y="15" width="6" height="6" rx="1.4"/><path d="M5 15v-3h14v3M12 9v3"/>',
  room: '<path d="M4 4h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H8l-5 4V6q0-2 1-2ZM10 16v1q0 1 2 1h5l4 3V10q0-2-2-2"/>',
  tonight: '<path d="M20.8 14a8.9 8.9 0 0 1-10.9-11A9.1 9.1 0 1 0 20.8 14Z"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16M6 8h5v4H6ZM8 16h4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m3 0h2m-7 3h2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.7"/><path d="m16 16 5 5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  rise: '<path d="M6 18 18 6M6 6h12v12"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  minus: '<path d="M5 12h14"/>',
  center: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2.7"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  compare: '<path d="M4 5h3q3 0 6 6t5 6h3M17 14l4 3-4 3M4 18h3q1 0 3-3M14 8q1-3 4-3h3M17 2l4 3-4 3"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  undo: '<path d="M10 5 4 10l6 5M4 10h10q6 0 6 5t-6 5h-2"/>',
  energy: '<path d="M13 2 4 14h7v8l9-12h-7z"/>',
  pin: '<path d="m9 5 10 10M10 6l-2 5-4 1 8 8 1-4 5-2M8 16l-5 5M12 3l9 9"/>',
  link: '<path d="M9 15l6-6m-4-2 2-2a4.4 4.4 0 1 1 6 6l-2 2M7 11l-2 2a4.4 4.4 0 1 0 6 6l2-2"/>',
  loop: '<path d="M19 9a7.4 7.4 0 1 0 .2 6M19 4v5h-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
  go: '<path d="M6 4v16l13-8Z"/>',
  pause: '<path d="M8 5v14m8-14v14"/>',
  note: '<path d="M13 3H5v18h14V9Zm0 0v6h6M8 13h8m-8 4h5"/>',
  terminal: '<path d="m5 7 5 5-5 5m8 0h6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  lens: '<path d="M4 5h16l-7 8v5l-3 2v-7Z"/>',
  hide: '<path d="M3 4h18v16H3zM15 4v16M10 9l-3 3 3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  move: '<path d="M3 12h18M12 3v18M9 6l3-3 3 3m0 12-3 3-3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  grid: '<path d="M3 4h7v7H3zm11 0h7v7h-7zM3 15h7v5H3zm11 0h7v5h-7z"/>',
  warn: '<path d="M12 3 2 20h20Zm0 6v4m0 3v.3"/>',
};
export const icon = (key, size = 17) =>
  '<svg viewBox="0 0 24 24" width="' +
  size +
  '" height="' +
  size +
  '" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  (paths[key] || '') +
  '</svg>';
export const mark =
  '<svg class="gd-mark" width="28" height="28" viewBox="0 0 36 36" fill="none" aria-hidden="true"><g transform="rotate(-33 18 18)" stroke="currentColor"><ellipse cx="18" cy="18" rx="15.5" ry="7" stroke-width="1.9"/><path d="M29 17A11 11 0 0 0 7 17M7 20a11 11 0 0 0 21 2" stroke-width="2.1"/></g><circle fill="currentColor" cx="18" cy="18" r="4.5"/></svg>';
export const act = (action, value = '') =>
  ' data-action="' + esc(action) + '" data-value="' + esc(value) + '"';
export const button = (
  action,
  name,
  { value = '', symbol = '', cls = '', disabled = false, title = '', tail = '' } = {},
) =>
  '<button type="button" class="gd-btn ' +
  cls +
  '"' +
  act(action, value) +
  (title ? ' title="' + esc(title) + '" aria-label="' + esc(title) + '"' : '') +
  (disabled ? ' disabled' : '') +
  '>' +
  (symbol ? icon(symbol) : '') +
  esc(name) +
  (tail ? icon(tail) : '') +
  '</button>';
export const iconButton = (action, symbol, title, value = '', cls = '') =>
  button(action, '', { value, symbol, title, cls: 'gd-square ' + cls });
export const note = (message, cls = '') => '<p class="gd-note ' + cls + '">' + esc(message) + '</p>';
export const meta = (text) => '<span class="gd-meta">' + esc(text) + '</span>';
export const dot = (color) =>
  '<i class="gd-dot" style="--dot:' + (/^#[0-9a-f]{6}$/i.test(color) ? color : '#a7ada9') + '"></i>';
export const formatText = (source) =>
  esc(source)
    .replace(/\*\*([^\n*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/^#{1,5}\s+(.+)$/gm, '<strong>$1</strong>');
export const panelHead = (title, action = 'back', hint = 'Back') =>
  '<div class="gd-panelhead"><h2>' + esc(title) + '</h2>' + iconButton(action, 'close', hint) + '</div>';
export const sumReceipt = (job) => [...(job?.calls || []), ...(job?.planChecks || [])];

// Use the same largest-remainder rule as the reviewed Office counter.
// Discussions can have four categories, including one usage check.
export function usageRows(t) {
  const order = t.kind === 'room' ? ['gemini', 'claude', 'gpt'] : [t.author, 'gpt', 'gemini'];
  const unique = [...new Set([...order, ...t.calls.map((c) => c.provider)])];
  const rows = unique.map((provider) => ({
    provider,
    calls: t.calls.filter((c) => c.provider === provider),
  }));
  rows.push({ provider: 'plan', calls: t.planChecks || [] });
  const active = rows.filter((r) => r.calls.length);
  const counts = active.map((r) => sumTokens(r.calls));
  const known = counts.reduce((a, b) => a + b, 0);
  const safe =
    active.every((row) =>
      row.calls.every((c) => Number.isSafeInteger(c.totalTokens) && c.totalTokens >= 0),
    ) &&
    known > 0 &&
    Number.isSafeInteger(known * 100) &&
    counts.every((v) => Number.isSafeInteger(v) && v >= 0);
  const shares =
    safe && active.length <= 3 ? usageShares(counts[0] || 0, counts[1] || 0, counts[2] || 0) : null;
  const result = active.map((r, i) => ({
    ...r,
    tokens: counts[i],
    share: safe ? (shares?.[i] ?? Math.floor((100 * counts[i]) / known)) : null,
  }));
  if (!shares && safe) {
    const left = 100 - result.reduce((sum, r) => sum + r.share, 0);
    const ranked = result.slice().sort((a, b) => ((100 * b.tokens) % known) - ((100 * a.tokens) % known));
    for (const row of ranked.slice(0, left)) row.share++;
  }
  return result;
}
