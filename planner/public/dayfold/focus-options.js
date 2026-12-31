import { place, label, hm, moveDay, dayKey, energies } from '../js/gravity-core.js';

// A local shortcut is an invitation, not a command. The Home input and the
// normal ChatGPT send action are unchanged. Never parse attached context.
export function focusHint(source) {
  const s = String(source || '')
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s.length > 280) return null;
  const energy = /\b(low[ -]energy|energy (?:is )?low|i'm tired|i am tired|something (?:easy|light))\b/.test(s)
    ? 'light'
    : /\b(high[ -]energy|energy (?:is )?high|deep work)\b/.test(s)
      ? 'high'
      : /\b(steady|medium|normal) energy\b/.test(s)
        ? 'usual'
        : null;
  const day = /\btomorrow\b/.test(s) ? 1 : /\b(today|tonight|now)\b/.test(s) ? 0 : undefined;
  const ask =
    /\b(?:what (?:can|should|could) i (?:do|work on|start|finish)|(?:pick|find|suggest|choose) (?:one |a |my next |me a )?(?:task|thing)|what fits|what's next)\b/.test(
      s,
    );
  const free =
    /\b(?:i have|i've got|i only have|i can spare|i got|free for|i'm free|available|to spare|left|free|time for)\b/.test(
      s,
    );
  if (!ask && !energy && !free) return null;
  const normal = s
    .replace(/\bhalf (?:an? |one )?hour\b/g, '30 min')
    .replace(/\b(?:one|an) hour\b/g, '60 min')
    .replace(
      /\b(ten|fifteen|twenty|thirty|forty[ -]five|sixty|ninety) minutes?\b/g,
      (_, n) =>
        ({ ten: 10, fifteen: 15, twenty: 20, thirty: 30, 'forty five': 45, sixty: 60, ninety: 90 })[
          n.replace('-', ' ')
        ] + ' min',
    );
  const windows = [...normal.matchAll(/(?<![\d.:-])\b(\d{1,4})\s*(hours?|hrs?|h|minutes?|mins?|m)\b/g)];
  if (windows.length > 1) return null;
  const minutes = windows.length ? Number(windows[0][1]) * (windows[0][2][0] === 'h' ? 60 : 1) : 30;
  if ((!windows.length && !ask) || minutes < 1 || minutes > 1440) return null;
  return { minutes, day, energy };
}

// Gravity owns the diary and the available minutes. The reviewed ranker only
// ever sees four fields after a real, conflict-free interval has been found.
export function focusOptions(frame, minutes, rank) {
  const { energy } = frame;
  const openings = frame.pool.map((task) => place(frame, task)).filter((s) => !s.why);
  const rows = openings.map(({ task: { id, minutes, due, priority } }) => ({ id, minutes, due, priority }));
  const selected = rank(rows, minutes, energy);
  const slot = openings.find((s) => s.task.id === selected);
  const others = selected ? rows.filter((row) => row.id !== selected) : [];
  const next = rank(others, minutes, energy);
  const runner = others.find((row) => row.id === next);
  const why = slot ? reason(slot.task, runner) : null;
  // Surface the nearest deadline a change in energy alone could make fit.
  // Don't suggest that increasing energy can repair a blocked calendar.
  const outside =
    energy === 'high'
      ? []
      : openings
          .map((s) => s.task)
          .filter(
            (t) =>
              t.dueSoon &&
              !t.overdue &&
              t.minutes <= minutes &&
              rank([t], minutes, energy) === null &&
              rank([t], minutes, 'high') === t.id,
          )
          .sort((a, b) => a.due - b.due);
  return { f: frame, slot, count: openings.length, why, outside };
}

function reason(pick, runner) {
  if (!runner) return 'The only task that fits these settings.';
  if (pick.priority !== runner.priority) return 'Highest priority among the tasks that fit.';
  if (pick.due !== runner.due) return 'Earliest deadline among tasks with the same priority.';
  if (pick.minutes !== runner.minutes)
    return (pick.minutes > runner.minutes ? 'Longer' : 'Shorter') + ' of the tasks tied on priority and deadline.';
  return 'First on the board among equally ranked tasks.';
}

export function dueLabel(task, now) {
  if (task.due == null) return '';
  if (task.due <= now) return 'Past due';
  const day = new Date(task.due - (task.timed ? 0 : 1));
  const today = new Date(now),
    key = dayKey(day);
  const date =
    key === dayKey(today)
      ? 'today'
      : key === dayKey(moveDay(today, 1))
        ? 'tomorrow'
        : day.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            ...(day.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
          });
  return 'Due ' + date + (task.timed ? ' at ' + hm(day) : '');
}

export function outsideLabel(task, frame) {
  return (
    'Outside ' +
    energies[frame.energy].label +
    ' · ' +
    task.title +
    ' · ' +
    label(task.minutes) +
    ' · ' +
    dueLabel(task, frame.now)
  );
}

// A rename, a moved deadline or a reschedule should all require a new look.
export function sameSuggestion(previous, live) {
  const before = previous.slot,
    after = live.slot;
  return (
    !!before &&
    !!after &&
    previous.f.zero === live.f.zero &&
    before.start === after.start &&
    before.end === after.end &&
    ['id', 'listId', 'title', 'minutes', 'priority', 'due', 'timed', 'overdue'].every(
      (key) => before.task[key] === after.task[key],
    ) &&
    previous.outside.length === live.outside.length &&
    previous.outside.every((t, i) => {
      const n = live.outside[i];
      return n.id === t.id && n.due === t.due && n.title === t.title && n.minutes === t.minutes;
    })
  );
}
