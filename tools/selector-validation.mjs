// Independent sorting oracle for the single-pass task selector.
const safe = (v, l, h) => Number.isSafeInteger(v) && l <= v && v <= h;
const known = ['light', 'usual', 'high'];
function oracle(rows, minutes, energy) {
  const index = known.indexOf(energy);
  if (index < 0 || !Array.isArray(rows) || !safe(minutes, 1, 1440)) return null;
  const limit = Math.min([25, 60, 1440][index], minutes);
  const ranked = rows
    .filter(
      (t) =>
        !!t &&
        typeof t === 'object' &&
        !Array.isArray(t) &&
        ['id', 'minutes', 'due', 'priority'].every((k) => Object.hasOwn(t, k)) &&
        typeof t.id === 'string' &&
        t.id.trim().length &&
        safe(t.priority, 0, 3) &&
        safe(t.minutes, 1, limit) &&
        (t.due === null || safe(t.due, 0, Number.MAX_SAFE_INTEGER)),
    )
    .sort(
      (x, y) =>
        y.priority - x.priority ||
        (x.due ?? Infinity) - (y.due ?? Infinity) ||
        (x.minutes - y.minutes) * (index === 2 ? -1 : 1),
    );
  return ranked.length ? ranked[0].id : null;
}
export function holdouts() {
  const all = [];
  const sample = (...args) => all.push({ fn: 'pickFocus', args, expected: oracle(...args) });
  const t = (id, m = 5, p = 1, due = null) => ({ id, minutes: m, priority: p, due });
  for (const energy of known) {
    for (const n of [1, 24, 25, 26, 59, 60, 61, 1439, 1440]) {
      sample([t('  Dayfold  ', n, 2, 0), t('second', n, 2, 0)], n, energy);
      sample([t('lower', n, 1, 1), t('highest', n, 3, Number.MAX_SAFE_INTEGER)], n, energy);
      sample([t('no deadline', n, 2), t('max deadline', n, 2, Number.MAX_SAFE_INTEGER)], n, energy);
      sample([t('A', n), t('a', n - 1), t('alias', n + 1)], n, energy);
    }
    for (const field of ['id', 'minutes', 'priority', 'due']) {
      const missing = t('missing');
      delete missing[field];
      sample([missing], 60, energy);
      for (const v of [' ', '\t\r\n', '\u00a0', '0', '4', 'a', 1e16, 1.5, 1, 0, -1, null, true, false, {}, []])
        sample([{ ...t('candidate'), [field]: v }], 90, energy);
    }
    sample([t('null', 7, 0, null), t('epoch', 7, 0, 0)], 10, energy);
    sample([t('  leading and trailing ', 8, 2), t('a', 8, 2)], 24, energy);
    sample([t('first', 25, 1, 19), t('last', 5, 1, 20), t('first', 26, 1, 20)], 30, energy);
  }
  for (const energy of [null, [], {}, 'Usual', 'light ', 'high\n', 'toString', '__proto__', '', 1, false, true]) {
    sample([t('n')], 60, energy);
  }
  for (const m of ['60', 60.1, 1e20, 0, 1, 1441, -1, null, true, [], {}]) sample([t('n')], m, 'high');
  let n = 0x6c8e9cf5;
  const next = (max) => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * max);
  };
  const choose = (options) => options[next(options.length)];
  for (let i = 0; i < 864; i++) {
    const rows = Array.from({ length: next(22) + 1 }, (_, j) => {
      const row = t(
        'row-' + i + '-' + j,
        choose([1, 5, 7, 15, 25, 26, 30, 45, 59, 60, 61, 90, 1440, next(120)]),
        next(4),
        choose([null, null, 0, 230, next(100), Number.MAX_SAFE_INTEGER]),
      );
      if (next(10) === 1) return choose([{}, null, [], false, 1, 'task']);
      if (next(10) === 1)
        row[choose(['id', 'minutes', 'priority', 'due'])] = choose([[], {}, ' ', false, '3', 1.4, -7]);
      if (next(6) === 1) row.extra = { labels: ['skip'] };
      return row;
    });
    sample(rows, choose([1, 5, 25, 30, 60, 90, 1440, next(120)]), choose(known));
  }
  return all;
}
