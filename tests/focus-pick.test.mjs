import test from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { createHash } from "node:crypto";
const digest = data => createHash("sha256").update(data).digest("hex");
import { cases } from '../tools/selector-brief.mjs';
import { holdouts } from '../tools/selector-validation.mjs';
import { pickFocus } from '../planner/public/dayfold/reviewed/pickFocus.js';
import {
  focusOptions,
  sameSuggestion,
  dueLabel,
  outsideLabel,
  focusHint,
} from '../planner/public/dayfold/focus-options.js';
import { dayStart, moveDay, frameFor, blocksFor, calendarWarning } from '../planner/public/js/gravity-core.js';

const freeze = (v) => {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v)) freeze(child);
    Object.freeze(v);
  }
  return v;
};
const tomorrow = new Date(2026, 11, 31, 0, 0, 0);
const today = new Date(2026, 11, 30, 7, 0, 0);
const time = (h, m = 0) => new Date(2026, 11, 31, h, m).toISOString();
const item = (id, est, priority = 0, extra = {}) => ({ id, text: id, est, priority, ...extra });
test('Home only offers local planning for clear short time and energy phrases', () => {
  assert.deepEqual(focusHint('I’ve got forty-five minutes tomorrow and low energy.'), {
    minutes: 45,
    day: 1,
    energy: 'light',
  });
  assert.deepEqual(focusHint('What can I do in half an hour?'), { minutes: 30, day: undefined, energy: null });
  assert.deepEqual(focusHint('2 hours free for deep work tonight'), { minutes: 120, day: 0, energy: 'high' });
  assert.deepEqual(focusHint('I have 20m to spare'), { minutes: 20, day: undefined, energy: null });
  for (const text of [
    '',
    'Write a 30 min script',
    'I have 1.5h',
    'I have 1hr 20 mins',
    '0h free',
    'I have an idea',
    'Please rename the label',
    'Free for 50h',
  ])
    assert.equal(focusHint(text), null, text);
});
const around = (energy, rows, minutes = 60, extra = {}, events = []) => {
  const board = {
    settings: { workStart: 9, workEnd: 22, capacity: 7 },
    cards: [{ kind: 'list', title: 'Project', id: 'X', items: rows }],
    blocks: [{ title: 'Taken', start: time(9), end: time(9, 30) }],
    ...extra,
  };
  const frame = frameFor(freeze(board), freeze(events), tomorrow, { now: +today, energy });
  return focusOptions(freeze(frame), minutes, pickFocus);
};
test('Reviewed file, public cases and independently generated frozen inputs', async () => {
  const buf = await readFile(new URL('../planner/public/dayfold/reviewed/pickFocus.js', import.meta.url));
  assert.equal(digest(buf), '4dc33bccf96db0296affbc38d89add17228217cfcadf66d3b6fbe63ff0ccd7cb');
  const extra = holdouts();
  assert.equal(extra.length, 1208);
  for (const c of freeze([...cases, ...extra])) {
    const before = structuredClone(c.args);
    assert.equal(pickFocus(...c.args), c.expected);
    assert.deepEqual(c.args, before);
  }
});
test('Low energy discloses the excluded deadline and leaves the rest of the calendar intact', () => {
  const rows = [item('Report', 45, 3, { due: time(14) }), item('Edit', 15, 1)];
  const light = around('light', rows);
  assert.equal(light.slot.task.id, 'Edit');
  assert.equal(light.outside.length, 1);
  assert.equal(outsideLabel(light.outside[0], light.f), 'Outside Low · Report · 45m · Due tomorrow at 14:00');
  const regular = around('usual', rows);
  assert.equal(regular.slot.task.id, 'Report');
  assert.match(regular.why, /Highest priority/);
  assert.equal(regular.outside.length, 0);
  const blocks = blocksFor(regular.f, [regular.slot], () => 'id');
  assert.equal(blocks[0].start, time(9, 30));
  assert.equal(blocks[0].end, time(10, 15));
  assert.equal(regular.f.entries.length, 1);
});
test('High, steady and low explain only an actual tie, no invented priority', () => {
  const rows = [item('A', 15), item('B', 25), item('C', 45)];
  const high = around('high', rows);
  assert.equal(high.slot.task.id, 'C');
  assert.match(high.why, /Longer/);
  assert.match(around('usual', rows).why, /Shorter/);
  assert.match(around('light', rows).why, /Shorter/);
  assert.match(around('usual', [item('A', 15), item('B', 15)]).why, /First/);
  assert.match(around('usual', [item('A', 15), item('B', 15, 0, { due: time(16) })]).why, /Earliest/);
});
test('Calendar collisions, tasks that are done, impossible deadlines and dates outside the horizon stay out of the energy note', () => {
  const rows = [
    item('Too long', 65, 3, { due: time(18) }),
    item('Too early', 45, 3, { due: time(10) }),
    item('Done', 45, 2, { done: true, due: time(12) }),
    item('Later', 45, 2, { due: time(40) }),
    item('Booked', 55, 3, { due: time(18) }),
    item('Edit', 15, 1),
  ];
  const result = around('light', rows, 60, { blocks: [{ start: time(12), end: time(13), itemId: 'Booked' }] }, [
    { summary: 'Morning call', start: time(8), end: time(9, 55) },
  ]);
  assert.equal(result.slot.task.id, 'Edit');
  assert.equal(result.slot.start, 595);
  assert.deepEqual(result.outside, []);
  assert.equal(around('light', [item('Long', 45, 3, { due: time(12) })]).slot, undefined);
});
test('Changing a displayed deadline, duration, title, priority or gap makes the preview stale', () => {
  const rows = [item('A', 30, 3, { due: time(15) }), item('B', 15, 1)];
  const original = around('usual', rows);
  assert.equal(sameSuggestion(original, around('usual', structuredClone(rows))), true);
  for (const delta of [{ text: 'Changed' }, { due: time(14) }, { priority: 2 }, { est: 45 }, { done: true }]) {
    const changed = around('usual', [{ ...rows[0], ...delta }, rows[1]]);
    assert.equal(sameSuggestion(original, changed), false);
  }
  assert.equal(
    sameSuggestion(original, around('usual', rows, 60, {}, [{ start: time(9), end: time(10) }])),
    false,
  );
  const light = around('light', rows);
  assert.equal(sameSuggestion(light, around('light', [rows[1]])), false);
});
test('Respect date-only deadlines, labels across New Year and unavailable calendar data', () => {
  const next = +moveDay(tomorrow, 1);
  assert.equal(dueLabel({ due: next, timed: false }, +today), 'Due tomorrow');
  assert.equal(dueLabel({ due: next, timed: true }, +today), 'Due Jan 1, 2027 at 00:00');
  assert.equal(dueLabel({ due: null }, +today), '');
  assert.equal(dueLabel({ due: +dayStart(today) }, +today), 'Past due');
  const settings = { feeds: [{ url: 'https://calendar.invalid/day.ics' }] };
  assert.ok(calendarWarning(settings, { events: [] }, tomorrow, +today));
  assert.equal(calendarWarning(settings, { lastSync: +today }, tomorrow, +today), '');
  assert.equal(calendarWarning({}, {}, tomorrow, +today), '');
});
