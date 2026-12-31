// Minutes are elapsed since local midnight, not wall-clock labels. A day can
// be 23 or 25 hours. Never change a due date to make a plan look feasible.
import { gravitySlot } from './gravity-slot.js';

export const minute = 60000;
export const dayStart = (day) => new Date(day.getFullYear(), day.getMonth(), day.getDate());
export const moveDay = (day, n) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + n);
export const dayKey = (day) =>
  [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join(
    '-',
  );
export const clock = (frame, m) => new Date(frame.zero + m * minute);
export const pad = (s) => String(s).padStart(2, '0');
export const hm = (t) => pad(t.getHours()) + ':' + pad(t.getMinutes());
export const when = (frame, m) => hm(clock(frame, m));
export const label = (minutes) => {
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  return (h ? h + 'h' : '') + (m || !h ? (h ? ' ' : '') + m + 'm' : '');
};
const bound = (n, a, b) => Math.min(b, Math.max(a, n));
const time = (field) => (field == null ? NaN : new Date(field).getTime());
const valid = (n) => Number.isFinite(n);
const number = (n, fallback) => (typeof n === 'number' && valid(n) ? n : fallback);
export function mergeBusy(ranges, lo, hi) {
  const merged = [];
  for (const [a, b] of ranges
    .map(([a, b]) => [Math.max(lo, a), Math.min(hi, b)])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && last[1] >= a) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return merged;
}
const length = (spans) => spans.reduce((n, [a, b]) => n + b - a, 0);
function makeTask(item, list) {
  const due = time(item.due),
    at = valid(due) && item.hasTime === false ? moveDay(new Date(due), 1).getTime() : due;
  const minutes =
    item.est > 0 && Number.isFinite(item.est)
      ? Math.ceil(item.est)
      : item.source?.type === 'canvas'
        ? item.points >= 50
          ? 180
          : item.points >= 10
            ? 90
            : 60
        : 30;
  return {
    id: item.id,
    title: String(item.text || 'Untitled task'),
    list: String(list.title || 'Planner'),
    listId: list.id,
    color: /^#[\da-f]{6}$/i.test(list.color) ? list.color : '#8ecbfc',
    minutes,
    due: valid(at) ? at : null,
    priority: number(item.priority, 0),
    timed: item.hasTime !== false,
  };
}
export const energies = {
  light: { label: 'Low', factor: 0.55 },
  usual: { label: 'Steady', factor: 1 },
  high: { label: 'High', factor: 1 },
};
export function frameFor(board, events, day, { now = Date.now(), energy = 'usual' } = {}) {
  const zero = dayStart(day).getTime(),
    next = moveDay(day, 1).getTime(),
    span = (next - zero) / minute;
  const wall = (hour) => {
    const d = new Date(zero);
    d.setMinutes(Math.round(hour * 60));
    return bound((+d - zero) / minute, 0, span);
  };
  const settings = board.settings || {};
  const open = wall(bound(number(settings.workStart, 8), 0, 24)),
    end = Math.max(open, wall(bound(number(settings.workEnd, 22), 0, 24)));
  const start = bound(Math.ceil((now - zero) / minute), open, end);
  const items = board.cards
    .filter((c) => c.kind === 'list')
    .flatMap((l) => (l.items || []).filter((it) => !it.done).map((it) => makeTask(it, l)));
  const existing = new Set();
  const entries = [];
  function add(b, event) {
    const a = time(b.start),
      z = time(b.end);
    if (!valid(a) || !valid(z) || z <= a) return;
    if (!event && b.itemId && z > now) existing.add(b.itemId);
    if (z <= zero || a >= next) return;
    const lo = Math.max(0, Math.floor((a - zero) / minute)),
      hi = Math.min(span, Math.ceil((z - zero) / minute));
    entries.push({
      id: b.id,
      start: lo,
      end: hi,
      title: String(event ? b.summary || 'Busy' : b.title || 'Focus'),
      itemId: event ? null : b.itemId || null,
      event,
      desk: !event && b.source === 'gravity',
      color: event ? '#82c9f6' : '#bada81',
    });
  }
  for (const event of events || []) {
    // Canvas assignments are deadlines in this Planner. They are already
    // represented as tasks. All-day labels are not timed events.
    if (!event.allDay && event.source !== 'canvas') add(event, true);
  }
  for (const b of board.blocks || []) add(b, false);
  entries.sort((a, b) => a.start - b.start || a.end - b.end);
  const spans = entries.map((b) => [b.start, b.end]);
  const busy = mergeBusy(spans, open, end);
  const work = mergeBusy(
    entries.filter((e) => !e.event).map((e) => [e.start, e.end]),
    0,
    span,
  );
  const booked = length(work);
  const available = end - start - length(mergeBusy(spans, start, end));
  const limit = Math.floor(bound(number(settings.capacity, 6), 0, 24) * 60);
  const budget = Math.floor(limit * (energies[energy]?.factor ?? 1));
  const free = Math.max(0, Math.min(available, budget - booked));
  for (const it of items) {
    it.scheduled = existing.has(it.id);
    it.overdue = it.due != null && it.due <= now;
    it.dueSoon = it.due != null && it.due <= next;
  }
  const upcoming = (a, b) =>
    Number(b.dueSoon) - Number(a.dueSoon) || b.priority - a.priority || (a.due ?? Infinity) - (b.due ?? Infinity);
  items.sort(upcoming);
  const pool = items.filter((it) => !it.scheduled);
  return {
    zero,
    next,
    span,
    now,
    open,
    start,
    end,
    items,
    pool,
    entries,
    busy,
    available,
    booked,
    budget,
    limit,
    free,
    energy,
    due: pool.filter((it) => it.dueSoon),
    held: Math.max(0, booked - budget),
  };
}

export const strategies = [
  { id: 'deadline', title: 'Deadline first', blurb: 'Start with the earliest deadlines.' },
  { id: 'deep', title: 'Deep work', blurb: 'Protect a long block for focused work.' },
  { id: 'clear', title: 'Afternoon free', blurb: 'Keep new work before noon.' },
];
function cutoff(frame, task) {
  // An expired task can still be recovered. A future deadline is a hard
  // boundary. An already late block is identified in the preview.
  if (task.due != null && task.due > frame.now)
    return Math.min(frame.end, Math.floor((task.due - frame.zero) / minute));
  return frame.end;
}
export function place(frame, task, target = frame.start, staged = [], mode = 'deadline') {
  const minutes = task.minutes;
  const remaining = frame.free - staged.reduce((n, b) => n + b.end - b.start, 0);
  const reject = (why, code) => ({ task, why, code });
  if (!Number.isInteger(minutes) || minutes < 1) return reject('Set a positive estimate.', 'duration');
  if (task.scheduled || staged.some((b) => b.task.id === task.id))
    return reject('Already on a plan.', 'duplicate');
  if (frame.end <= frame.start) return reject('No working time left.', 'day');
  if (remaining < minutes) return reject(label(minutes - remaining) + ' over your available time.', 'capacity');
  const noon = new Date(frame.zero);
  noon.setHours(12, 0, 0, 0);
  const deadline = cutoff(frame, task);
  const end = mode === 'clear' ? Math.min(deadline, (+noon - frame.zero) / minute) : deadline;
  if (deadline < frame.start + minutes) return reject('It won’t fit before the deadline.', 'deadline');
  if (end < frame.start + minutes) return reject('Your afternoon is protected.', 'noon');
  const busy = frame.busy.concat(staged.map((b) => [b.start, b.end]));
  const at = gravitySlot(frame.start, end, minutes, busy, bound(Math.round(target), 0, frame.span));
  if (at === null)
    return reject(
      mode === 'clear'
        ? 'No morning gap.'
        : deadline < frame.end
          ? 'No gap before the deadline.'
          : 'No continuous ' + label(minutes) + ' gap.',
      'gap',
    );
  return { task, start: at, end: at + minutes, target: Math.round(target) };
}

export const orderByDeadline = (a, b) =>
  (a.due ?? Infinity) - (b.due ?? Infinity) || b.priority - a.priority || a.minutes - b.minutes;
export function selection(frame, picked) {
  if (picked?.length) return frame.pool.filter((t) => picked.includes(t.id));
  // Keep unrelated long-term lists out of the automatic plan when work is due.
  return frame.due.length ? frame.due : frame.pool.slice(0, 6);
}
export function planDay(frame, tasks, mode = 'deadline', pinned = []) {
  const planned = [...pinned],
    missed = [];
  const ranked = tasks.filter((t) => !pinned.some((b) => b.task.id === t.id));
  const nowHour = clock(frame, frame.start).getHours();
  const weight = (t) =>
    t.minutes * (frame.energy === 'light' || (frame.energy !== 'high' && nowHour >= 19) ? -1 : 1);
  ranked.sort((a, b) => {
    if (mode === 'deep') return weight(b) - weight(a) || orderByDeadline(a, b);
    if (mode === 'clear')
      return Number(b.dueSoon) - Number(a.dueSoon) || a.minutes - b.minutes || orderByDeadline(a, b);
    return orderByDeadline(a, b);
  });
  for (const task of ranked) {
    const slot = place(frame, task, frame.start, planned, mode);
    if (slot.why) missed.push(slot);
    else planned.push(slot);
  }
  planned.sort((a, b) => a.start - b.start);
  return {
    mode,
    planned,
    missed,
    total: planned.reduce((n, b) => n + b.end - b.start, 0),
    late: missed.filter((m) => m.task.dueSoon).length,
    held: pinned.length,
  };
}
export function suggestTrade(frame, plan) {
  for (const { task } of plan.missed) {
    for (const drop of [...plan.planned].reverse()) {
      if (drop.pinned || drop.task.priority > task.priority) continue;
      const slot = place(
        frame,
        task,
        drop.start,
        plan.planned.filter((p) => p !== drop),
        plan.mode,
      );
      if (!slot.why) return { drop, slot };
    }
  }
  return null;
}
export function planValid(frame, slots) {
  if (!slots.length) return false;
  const checked = [];
  for (const slot of slots) {
    const live = slot.task.review ? slot.task : frame.pool.find((t) => t.id === slot.task.id);
    if (
      !live ||
      live.title !== slot.task.title ||
      live.minutes !== slot.task.minutes ||
      live.due !== slot.task.due
    )
      return false;
    const current = place(frame, live, slot.start, checked);
    if (current.why || current.start !== slot.start || current.end !== slot.end) return false;
    checked.push(slot);
  }
  return true;
}
export function blocksFor(frame, slots, uid) {
  if (!planValid(frame, slots)) throw Error('Your day changed. Preview the new openings before saving.');
  return slots.map((b) => ({
    id: uid(),
    itemId: b.task.review ? null : b.task.id,
    title: b.task.title,
    start: clock(frame, b.start).toISOString(),
    end: clock(frame, b.end).toISOString(),
    source: 'gravity',
  }));
}
export function canRemove(blocks, created) {
  return (
    !!created?.length &&
    created.every((b) =>
      blocks.some(
        (curr) =>
          curr.source === 'gravity' &&
          curr.id === b.id &&
          curr.start === b.start &&
          curr.end === b.end &&
          curr.itemId === b.itemId &&
          curr.title === b.title &&
          !curr.gcalId,
      ),
    )
  );
}
export const segmentDate = (day) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(day);
export function dueLabel(t, frame) {
  if (t.scheduled) return 'Scheduled';
  if (!t.due) return t.list;
  const d = new Date(t.timed ? t.due : t.due - 1);
  if (t.overdue) return 'Late · ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (+dayStart(d) === frame.zero) return t.timed ? 'Due ' + hm(d) : 'Due today';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
export function pinPoint(size, minutes, frame) {
  const fraction = bound((minutes - frame.open) / Math.max(1, frame.end - frame.open), 0, 1);
  const angle = ((130 + 280 * fraction) * Math.PI) / 180;
  return [size / 2 + Math.cos(angle) * size * 0.393, size / 2 + Math.sin(angle) * size * 0.393];
}
export function targetTime(x, y, frame) {
  let angle = ((Math.atan2(y, x) * 180) / Math.PI + 360 - 130) % 360;
  if (angle > 320) angle = 0;
  return Math.round(frame.open + (Math.min(280, angle) * (frame.end - frame.open)) / 280);
}
export function decisions(jobs, goals, snoozes = {}, now = Date.now()) {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const cards = [];
  for (const j of jobs) {
    const g = goals.find((g) => g.taskIds.includes(j.id) || g.roomId === j.id);
    if (snoozes[j.id]?.at > now && snoozes[j.id]?.updated === j.updated) continue;
    const nextSteps = g
      ? g.taskIds
          .slice(g.taskIds.indexOf(j.id) + 1)
          .filter((id) => ['draft', 'queued'].includes(byId.get(id)?.status)).length
      : 0;
    const action = (score, why, cta, minutes) =>
      cards.push({ j, why, cta, minutes, score: score + Math.min(4, nextSteps), nextSteps });
    if (j.integrity === false || j.status === 'blocked')
      action(10, 'Work stopped. Inspect the failure before spending another attempt.', 'Inspect failure', 3);
    else if (j.status === 'awaiting_test')
      action(8, 'The reviewer accepted it. Runtime evidence is missing.', 'Check evidence', 4);
    else if (j.status === 'reported' && j.kind === 'room' && !g)
      action(7, 'The team has weighed in. A direction still needs your decision.', 'Read proposals', 2);
    else if (j.status === 'draft' && (!g || g.next?.id === j.id))
      action(6, 'Nothing will run until you approve the assignment.', 'Review scope', 2);
    else if (j.status === 'paused' || j.status === 'needs_brief')
      action(5, 'This brief needs your input before work can resume.', 'Read brief', 3);
    else if (g?.devicePending && g.next?.id === j.id)
      action(9, 'Code passed in isolation. The installed experience still needs checking.', 'View evidence', 3);
  }
  return cards.sort((a, b) => b.score - a.score || b.j.updated - a.j.updated);
}

// Damped spring for the flight into the proposed slot. World velocity is
// pixels/ms. This only moves the preview, never the scheduling calculation.
export function springPath(dx, dy, vx = 0, vy = 0) {
  const h = 1 / 120,
    stiffness = 269,
    drag = 2 * 0.78 * Math.sqrt(stiffness);
  let x = 0,
    y = 0,
    u = bound(vx * 1000, -2000, 2000),
    v = bound(vy * 1000, -2000, 2000);
  const points = [[0, 0]];
  for (let k = 0; k < 57; k++) {
    u += (stiffness * (dx - x) - drag * u) * h;
    v += (stiffness * (dy - y) - drag * v) * h;
    x += u * h;
    y += v * h;
    if (k % 3 === 2) points.push([x, y]);
  }
  points.push([dx, dy]);
  return points;
}

export function calendarWarning(settings, calendar, date, now = Date.now()) {
  const feeds = settings?.feeds || [];
  const configured =
    feeds.some((x) => x.on !== false && x.url) ||
    (settings.googleClientId && settings.googleCalendars?.length);
  if (!configured) return '';
  if (calendar.syncing) return 'Calendar refresh in progress. New commitments may still arrive.';
  if (Object.keys(calendar.errors || {}).length)
    return 'A calendar failed to refresh. Some conflicts may be missing.';
  if (!calendar.lastSync || now - calendar.lastSync > 3600000)
    return 'Calendar data may be out of date.';
  const synced = new Date(calendar.lastSync);
  if (+date < +moveDay(synced, -45) || +date >= +moveDay(synced, 120))
    return 'This date is outside the synced calendar range.';
  return '';
}
