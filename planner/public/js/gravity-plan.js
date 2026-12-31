import {
  clock,
  dayKey,
  energies,
  label,
  dueLabel,
  when,
  segmentDate,
  strategies,
  selection,
  planDay,
  suggestTrade,
  place,
  planValid,
  canRemove,
  moveDay,
} from './gravity-core.js';
import {
  esc,
  fmt,
  act,
  icon,
  button,
  iconButton,
  dot,
  panelHead,
  meta,
  note,
  pretty,
  sumTokens,
  sumReceipt,
  dateTime,
} from './gravity-ui.js';
import { deskCanvas } from './gravity-dial.js';

export const dayName = (day) => {
  const now = new Date();
  return dayKey(day) === dayKey(now)
    ? 'Today'
    : dayKey(day) === dayKey(moveDay(now, 1))
      ? 'Tomorrow'
      : segmentDate(day);
};
const stamp = (f, slot) => when(f, slot.start) + ' – ' + when(f, slot.end);
const taskColor = (t) => '<span class="gd-tag">' + dot(t.color) + esc(t.list) + '</span>';
export const routeOf = (v, id) => v.links[id] || {};
const linkCount = (v, id) => ['office', 'room'].filter((k) => routeOf(v, id)[k]).length;
const top = (v, f) => {
  const today = dayKey(v.day) === dayKey(new Date());
  const err = v.feedError;
  return (
    '<section class="gd-dayhead"><div class="gd-line">' +
    '<button class="gd-date" data-action="calendar">' +
    icon('cal', 18) +
    '<strong>' +
    esc(segmentDate(v.day)) +
    '</strong>' +
    icon('down', 13) +
    '</button>' +
    '<input aria-label="Planning date" type="date" id="gd-date" value="' +
    dayKey(v.day) +
    '">' +
    '<div class="gd-row">' +
    (!today ? button('today', 'Today', { cls: 'gd-textsmall' }) : '') +
    iconButton('day', 'left', 'Previous day', '-1') +
    iconButton('day', 'right', 'Next day', '1') +
    '</div></div>' +
    '<div class="gd-line gd-energy"><span>' +
    icon('energy', 15) +
    'Energy</span><div class="gd-seg">' +
    Object.entries(energies)
      .map(
        ([id, e]) =>
          '<button' +
          act('energy', id) +
          ' aria-pressed="' +
          (f.energy === id) +
          '" title="' +
          esc(
            id === 'light'
              ? '55% of your daily limit. Shorter focus blocks first.'
              : id === 'high'
                ? 'Use your full limit. Keep deep work available in the evening.'
                : 'Full limit. Lighter focus blocks from 7 PM.',
          ) +
          '">' +
          e.label +
          '</button>',
      )
      .join('') +
    '</div></div>' +
    (err ? note(err, 'gd-warn') : '') +
    (f.held
      ? note('Already booked ' + label(f.held) + ' beyond today’s limit. Existing plans stay put.', 'gd-warn')
      : '') +
    '</section>'
  );
};
function summary(v, f) {
  const competing = comparisonTasks(v, f);
  const need = competing.reduce((s, t) => s + t.minutes, 0);
  const over = Math.max(0, need - f.free);
  const due = competing.filter((t) => t.dueSoon).length;
  if (!competing.length) return '';
  const what = v.picks.length
    ? competing.length + ' selected'
    : filtering(v)
      ? competing.length + (v.pins.length ? ' incl. pins' : competing.length === 1 ? ' match' : ' matches')
      : due
        ? due + ' due or late'
        : 'Next ' + competing.length + ' tasks';
  return (
    '<button class="gd-capacity"' +
    act('compare') +
    '><span class="gd-line"><strong>' +
    what +
    '</strong>' +
    '<span class="' +
    (over ? 'gd-warn' : '') +
    '">' +
    (over ? label(over) + ' over' : label(need) + ' needed') +
    icon('right', 15) +
    '</span></span>' +
    '<span class="gd-meter"><i style="width:' +
    Math.round(100 * Math.min(f.free / Math.max(need, 1), 1)) +
    '%"></i></span>' +
    '<span class="gd-muted">' +
    label(f.free) +
    ' available for ' +
    label(need) +
    ' of work</span></button>'
  );
}
const scopes = {
  all: 'All tasks',
  current: 'Not late',
  day: 'Due this day',
  late: 'Late',
  undated: 'No date',
};
const filtering = (v) => Boolean(v.query.trim()) || (v.scope && v.scope !== 'all');
export function filtered(v, f) {
  const q = v.query.trim().toLowerCase();
  return f.items.filter((t) => {
    if (v.selectedOnly && !v.picks.includes(t.id)) return false;
    if (!(t.title + ' ' + t.list).toLowerCase().includes(q)) return false;
    if (v.scope === 'current') return !t.overdue;
    if (v.scope === 'late') return t.overdue;
    if (v.scope === 'undated') return t.due == null;
    if (v.scope === 'day') {
      if (t.due == null) return false;
      const due = t.timed ? t.due : t.due - 1;
      return due >= f.zero && due < f.next;
    }
    return true;
  });
}
// A search must never silently add work from an unrelated list. Explicit
// picks and pins can span several searches and remain visible in the preview.
export function comparisonTasks(v, f) {
  const chosenTasks =
    v.picks.length || !filtering(v) ? selection(f, v.picks) : filtered(v, f).filter((t) => !t.scheduled);
  const byId = new Map(chosenTasks.map((t) => [t.id, t]));
  for (const pin of v.pins) byId.set(pin.task.id, pin.task);
  return Array.from(byId.values());
}
function scopePicker(v) {
  return (
    '<label class="gd-scope" data-from-all="' +
    (v.scope === 'all') +
    '">' +
    icon('lens', 14) +
    esc(scopes[v.scope] || scopes.all) +
    '<select id="gd-scope" aria-label="Filter tasks by due date">' +
    Object.entries(scopes)
      .map(
        ([key, title]) =>
          '<option value="' + key + '"' + (v.scope === key ? ' selected' : '') + '>' + title + '</option>',
      )
      .join('') +
    '</select></label>'
  );
}
export function candidates(v, f) {
  const pool = filtered(v, f).filter((t) => !t.scheduled);
  const start = (v.page + pool.length) % Math.max(1, pool.length);
  const cycle = pool.slice(start).concat(pool.slice(0, start));
  return cycle;
}
function queueItem(v, f, t) {
  const is = v.picks.includes(t.id),
    links = linkCount(v, t.id);
  return (
    '<div class="gd-taskrow">' +
    (!t.scheduled
      ? '<button class="gd-tick"' +
        act('pick', t.id) +
        ' aria-pressed="' +
        is +
        '" aria-label="' +
        esc((is ? 'Remove from' : 'Add to') + ' comparison, ' + t.title) +
        '" title="Include in parallel days">' +
        (is ? icon('check', 13) : icon('plus', 12)) +
        '</button>'
      : '<span class="gd-clock">' + icon('clock', 14) + '</span>') +
    '<button class="gd-task"' +
    act('select', t.id) +
    (t.scheduled ? '' : ' data-throw="' + esc(t.id) + '"') +
    '>' +
    '<span class="gd-taskname">' +
    esc(t.title) +
    '</span><span class="gd-tasksub">' +
    taskColor(t) +
    (t.due || t.scheduled
      ? '<span class="' +
        (t.overdue && !t.scheduled ? 'gd-warn' : '') +
        '">' +
        esc(dueLabel(t, f)) +
        '</span>'
      : '') +
    (links ? icon('link', 13) : '') +
    '</span></button>' +
    '<span class="gd-mins">' +
    label(t.minutes) +
    '</span></div>'
  );
}
const empty = (title, body, action = '') =>
  '<div class="gd-empty"><h3>' + esc(title) + '</h3>' + note(body) + action + '</div>';
function agendaRow(f, b, ghost = false) {
  const task = ghost ? b.task : f.items.find((t) => t.id === b.itemId);
  const color = ghost ? '#d9ff64' : b.event ? '#83c3fa' : b.desk ? '#70dfbc' : '#c7b1fb';
  const text = ghost ? b.task.title : b.title;
  const interactive = task && !task.review && !ghost;
  const tag = interactive ? 'button' : 'div';
  return (
    '<' +
    tag +
    ' class="gd-agenda' +
    (ghost ? ' new' : '') +
    '"' +
    (interactive ? act('select', task.id) : '') +
    '><time>' +
    when(f, b.start) +
    '</time>' +
    '<span style="--block:' +
    color +
    '"><strong>' +
    esc(text) +
    '</strong><small>' +
    when(f, b.end) +
    ' · ' +
    label(b.end - b.start) +
    ' · ' +
    (ghost ? (b.pinned ? 'Pinned' : 'Preview') : b.event ? 'Calendar' : b.desk ? 'Gravity Desk' : 'Planner') +
    '</small></span>' +
    (interactive ? icon('right', 14) : '') +
    '</' +
    tag +
    '>'
  );
}
function dayList(v, f) {
  const active = v.pane === 'timeline';
  const entries = f.entries;
  const tasks = filtered(v, f);
  const open = tasks.filter((t) => !t.scheduled),
    taken = tasks.filter((t) => t.scheduled);
  const expected = v.undoable;
  return (
    '<aside class="gd-pane">' +
    top(v, f) +
    '<div class="gd-tabs">' +
    '<button' +
    act('pane', 'queue') +
    ' aria-selected="' +
    !active +
    '">Tasks <small>' +
    (filtering(v) || v.selectedOnly ? open.length : f.pool.length) +
    '</small></button>' +
    '<button' +
    act('pane', 'timeline') +
    ' aria-selected="' +
    active +
    '">Timeline <small>' +
    entries.length +
    '</small></button>' +
    (expected
      ? button('undo', 'Undo', { symbol: 'undo', cls: 'gd-undo', title: 'Undo the last Desk plan' })
      : '') +
    '</div>' +
    (active
      ? '<div class="gd-scroll" data-scroll="timeline">' +
        '<div class="gd-trim"><h3>' +
        esc(dayName(v.day)) +
        '</h3>' +
        note(
          label(f.booked) + ' of ' + label(f.budget) + ' focus time booked. Calendar commitments stay fixed.',
        ) +
        '</div>' +
        (entries.length
          ? entries.map((b) => agendaRow(f, b)).join('')
          : empty(
              'A clear day',
              'Choose a task to preview a time.',
              button('pane', 'Browse tasks', { value: 'queue', cls: 'gd-soft' }),
            )) +
        '</div>'
      : '<div class="gd-queue-head"><div class="gd-scope-row"><label class="gd-find">' +
        icon('search', 16) +
        '<input type="search" id="gd-query" placeholder="Find a task or list" value="' +
        esc(v.query) +
        '" aria-label="Find a task or list"><kbd>⌘K</kbd></label>' +
        scopePicker(v) +
        '</div>' +
        (v.picks.length
          ? '<div class="gd-line">' +
            button('selectedOnly', v.selectedOnly ? 'Show all' : 'Selected · ' + v.picks.length, {
              cls: 'gd-textsmall',
              symbol: 'lens',
            }) +
            button('clearPicks', 'Clear', { cls: 'gd-textsmall' }) +
            '</div>'
          : '') +
        summary(v, f) +
        '</div>' +
        '<div class="gd-scroll gd-queue" data-scroll="queue">' +
        open.map((t) => queueItem(v, f, t)).join('') +
        (taken.length
          ? '<div class="gd-section">Already scheduled</div>' + taken.map((t) => queueItem(v, f, t)).join('')
          : '') +
        (!tasks.length
          ? empty(
              filtering(v) ? 'No matches' : 'No open tasks',
              filtering(v) ? 'Try another list or due date.' : 'Add a first task and drop it on the dial.',
              filtering(v)
                ? button('resetSearch', 'Clear filters', { cls: 'gd-soft' })
                : button('add', 'Add a task', { symbol: 'plus', cls: 'gd-soft' }),
            )
          : '') +
        '</div>') +
    '<div class="gd-foot">' +
    button('add', 'Add task', { symbol: 'plus', cls: 'gd-subdued' }) +
    button('compare', 'Parallel days', {
      symbol: 'compare',
      cls: 'gd-bright',
      disabled: !comparisonTasks(v, f).length,
    }) +
    '</div></aside>'
  );
}
function linked(v, t) {
  if (!t || t.review) return '';
  const links = routeOf(v, t.id);
  const j = v.remote?.jobs?.find((j) => j.id === links.office),
    r = v.remote?.jobs?.find((j) => j.id === links.room);
  const job = v.records.get(links.office);
  const decision = v.decisions[links.room];
  return (
    '<section class="gd-linked"><div class="gd-line"><h3>Shared work</h3>' +
    button('linkList', 'Link record', { cls: 'gd-textsmall', symbol: 'link', disabled: !v.remote }) +
    '</div>' +
    (j
      ? '<button class="gd-linkrow"' +
        act('openTask', j.id) +
        '>' +
        icon('office') +
        '<span><strong>' +
        esc(j.title) +
        '</strong><small>' +
        esc(pretty(j.author) + ' · ' + pretty(j.status)) +
        (job ? ' · ' + fmt(sumTokens(sumReceipt(job))) + ' tokens' : '') +
        '</small></span>' +
        icon('right', 15) +
        '</button>' +
        (job?.goal ? note(job.goal.slice(0, 190) + (job.goal.length > 190 ? '…' : '')) : '') +
        (j.gates?.checks ? note('Sandbox · ' + j.gates.checks) : '') +
        (!j.gates?.checks && j.reason ? note(j.reason) : '') +
        button('unlink', 'Remove Office link', { value: 'office', cls: 'gd-textsmall' })
      : links.office
        ? note('Linked record unavailable. Reconnect Office to read it.')
        : button('brief', 'Prepare a handoff', {
            value: 'handoff',
            symbol: 'office',
            cls: 'gd-linebutton',
          })) +
    (r
      ? '<button class="gd-linkrow"' +
        act('openRoom', r.id) +
        '>' +
        icon('room') +
        '<span><strong>' +
        esc(r.title) +
        '</strong><small>Room · ' +
        esc(pretty(r.status)) +
        '</small></span>' +
        icon('right', 15) +
        '</button>' +
        (decision ? note('Your decision · ' + decision.text) : note('No decision recorded yet.')) +
        button('unlink', 'Remove Room link', { value: 'room', cls: 'gd-textsmall' })
      : links.room
        ? note('Linked discussion unavailable. Reconnect Office to read it.')
        : button('brief', 'Ask Agent Room', { value: 'room', symbol: 'room', cls: 'gd-linebutton' })) +
    note('Links stay on this Mac. You preview any text before sharing it.') +
    '</section>'
  );
}
function inspector(v, f, t) {
  const slot = v.slot;
  const scheduled = f.entries.filter((b) => b.itemId === t.id);
  const target = when(f, v.target ?? f.start);
  const hit = slot && !slot.why;
  const blocked = slot?.why;
  const samePreview = hit && slot.start === slot.target;
  const alert = t.overdue ? 'The deadline has passed. Booking work won’t change it.' : '';
  const pos =
    slot && !slot.why
      ? f.entries.filter((b) => b.start < slot.target + t.minutes && b.end > slot.target)
      : [];
  const conflict = pos.length ? 'Overlaps ' + pos.map((b) => stamp(f, b)).join(', ') + '. ' : '';
  return (
    '<aside class="gd-pane">' +
    panelHead(t.review ? 'Human review' : 'Task details', 'back', 'Back to the day') +
    '<div class="gd-scroll gd-inside" data-scroll="task">' +
    taskColor(t) +
    '<h2 class="gd-title">' +
    esc(t.title) +
    '</h2>' +
    '<div class="gd-info">' +
    icon('clock', 15) +
    label(t.minutes) +
    (t.due || t.scheduled ? ' · ' + esc(dueLabel(t, f)) : '') +
    '</div>' +
    (alert ? note(alert, 'gd-warn') : '') +
    (v.feedError ? note(v.feedError, 'gd-warn') : '') +
    (t.scheduled
      ? note(
          scheduled.length
            ? 'On the timeline at ' + scheduled.map((b) => stamp(f, b)).join(', ') + '.'
            : 'Scheduled on another day. Check Planner to change the block.',
        )
      : '<div class="gd-plots"><div class="gd-line"><label for="gd-target">Aim for</label>' +
        '<input id="gd-target" type="time" value="' +
        esc(target) +
        '" aria-label="Aim for"></div>' +
        '<div class="gd-line gd-dayjump">' +
        iconButton('day', 'left', 'Check previous day', '-1') +
        '<button data-action="calendar">' +
        esc(segmentDate(v.day)) +
        '</button><input type="date" id="gd-date" aria-label="Planning date" value="' +
        dayKey(v.day) +
        '">' +
        iconButton('day', 'right', 'Check next day', '1') +
        '</div>' +
        (hit
          ? '<section class="gd-slot" data-slot-start="' +
            slot.start +
            '" data-slot-end="' +
            slot.end +
            '">' +
            meta('Preview') +
            '<strong>' +
            stamp(f, slot) +
            '</strong>' +
            note(
              samePreview
                ? 'This opening fits your estimate.'
                : conflict +
                    'Nearest opening, ' +
                    label(Math.abs(slot.start - slot.target)) +
                    (slot.start < slot.target ? ' earlier.' : ' later.'),
            ) +
            '</section>'
          : blocked
            ? '<section class="gd-slot is-blocked">' +
              meta('No opening') +
              note(blocked) +
              button('day', 'Check next day', { value: '1', tail: 'right', cls: 'gd-subdued' }) +
              '</section>'
            : note('Set a target time, then preview the closest opening.')) +
        '</div>') +
    linked(v, t) +
    '</div>' +
    '<div class="gd-foot">' +
    (t.scheduled
      ? button('inBoard', 'Open in Planner', { symbol: 'board', cls: 'gd-soft', value: t.id })
      : (t.review
          ? ''
          : button('pin', v.pins.some((b) => b.task.id === t.id) ? 'Unpin' : 'Pin to plans', {
              symbol: 'pin',
              cls: 'gd-subdued',
              disabled: !hit,
            })) +
        (hit
          ? button('save', 'Save block', { symbol: 'check', cls: 'gd-bright' })
          : button('aim', 'Preview time', { symbol: 'clock', cls: 'gd-bright' }))) +
    '</div></aside>'
  );
}
export function desk(v, f) {
  const t = v.review || f.items.find((item) => item.id === v.selected);
  const slots = v.slot && !v.slot.why ? [v.slot] : v.pins;
  return (
    deskCanvas(f, candidates(v, f).length, slots, dayName(v.day)) + (t ? inspector(v, f, t) : dayList(v, f))
  );
}
export function dayOptions(v, f) {
  const tasks = comparisonTasks(v, f);
  return strategies.map((mode) => planDay(f, tasks, mode.id, v.pins));
}
export const chosen = (v, f) => v.customPlan || dayOptions(v, f).find((p) => p.mode === v.mode);
function strip(f, p) {
  const width = Math.max(1, f.end - f.open);
  return (
    '<div class="gd-par-strip" aria-hidden="true">' +
    [...f.entries, ...p.planned]
      .map((b) => {
        const from = Math.max(f.open, b.start),
          to = Math.min(f.end, b.end);
        if (to <= from) return '';
        return (
          '<i style="left:' +
          (100 * (from - f.open)) / width +
          '%;width:' +
          (100 * (to - from)) / width +
          '%;background:' +
          (b.task ? '#d9ff64' : b.event ? '#83c3fa' : b.desk ? '#70dfbc' : '#c7b1fb') +
          '"></i>'
        );
      })
      .join('') +
    '</div>'
  );
}
export function compare(v, f) {
  const options = dayOptions(v, f);
  const active = chosen(v, f),
    trade = suggestTrade(f, active),
    available = planValid(f, active.planned);
  const title = segmentDate(v.day);
  return (
    '<section class="gd-parallel gd-scroll" data-scroll="compare">' +
    '<div class="gd-line">' +
    meta(title) +
    button('closeCompare', 'Back to dial', { symbol: 'left', cls: 'gd-subdued' }) +
    '</div>' +
    '<h1>Parallel days</h1>' +
    note(
      (v.picks.length
        ? 'Using your selection'
        : filtering(v)
          ? 'Using filtered tasks'
          : 'Compare three schedules') +
        (v.pins.length ? ' and pins' : '') +
        '. Calendar events and existing blocks stay in every version.',
    ) +
    '<div class="gd-versions">' +
    options
      .map((base, i) => {
        const mode = strategies[i],
          on = mode.id === v.mode;
        const plan = on ? active : base;
        const low = f.energy === 'light' || (f.energy !== 'high' && clock(f, f.start).getHours() >= 19);
        const adjusted = low && mode.id === 'deep';
        return (
          '<button class="gd-version" aria-pressed="' +
          on +
          '"' +
          act('version', mode.id) +
          '>' +
          '<span class="gd-line">' +
          meta('0' + (i + 1)) +
          (on ? icon('check', 18) : '') +
          '</span>' +
          '<strong>' +
          (adjusted ? 'Light focus' : mode.title) +
          '</strong>' +
          note(adjusted ? 'Prefer shorter work at this energy level.' : mode.blurb) +
          '<span class="gd-par-value">' +
          label(plan.total) +
          '</span>' +
          strip(f, plan) +
          '<div class="gd-line"><small>' +
          plan.planned.length +
          ' fit</small><small>' +
          plan.missed.length +
          ' outside</small></div></button>'
        );
      })
      .join('') +
    '</div>' +
    (v.pins.length
      ? '<div class="gd-line">' +
        note(v.pins.length + ' manual placements kept in every version.') +
        button('unpinAll', 'Clear pins', { cls: 'gd-textsmall' }) +
        '</div>'
      : '') +
    '<div class="gd-leftout"><div class="gd-line"><h2>Outside the plan</h2>' +
    meta(active.missed.length + ' tasks') +
    '</div>' +
    (trade
      ? '<section class="gd-trade"><div><h3>One possible swap</h3>' +
        note(
          'Replace “' +
            trade.drop.task.title +
            '” with “' +
            trade.slot.task.title +
            '” at ' +
            when(f, trade.slot.start) +
            '.',
        ) +
        '</div>' +
        button('trade', 'Try swap', { symbol: 'compare', cls: 'gd-soft' }) +
        '</section>'
      : '') +
    (active.missed.length
      ? active.missed
          .map(
            ({ task, why }) =>
              '<div class="gd-remaining-row"><span>' +
              dot(task.color) +
              esc(task.title) +
              '</span>' +
              note(why) +
              '</div>',
          )
          .join('')
      : note(
          active.planned.length
            ? 'Every task in this comparison fits.'
            : 'Choose tasks on the dial to compare schedules.',
        )) +
    '</div></section>' +
    '<aside class="gd-pane">' +
    top(v, f) +
    '<div class="gd-panelhead"><h2>Proposed timeline</h2>' +
    meta(active.planned.length + ' new') +
    '</div>' +
    '<div class="gd-scroll" data-scroll="proposed">' +
    [...f.entries, ...active.planned]
      .sort((a, b) => a.start - b.start)
      .map((b) => agendaRow(f, b, !!b.task))
      .join('') +
    (!active.planned.length
      ? empty('No new blocks', 'Try a different date or choose another version.')
      : '') +
    '</div>' +
    '<div class="gd-foot gd-presave">' +
    note('Saves to Planner only. Undo the whole group in one step.') +
    button(
      'savePlan',
      'Save ' + active.planned.length + ' ' + (active.planned.length === 1 ? 'block' : 'blocks'),
      { cls: 'gd-bright', symbol: 'check', disabled: !available },
    ) +
    '</div></aside>'
  );
}
