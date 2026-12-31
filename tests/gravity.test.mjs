import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparisonTasks, dayOptions } from '../planner/public/js/gravity-plan.js';
import { tokenLabel } from '../planner/public/js/gravity-ui.js';
import { gravitySlot } from '../planner/public/js/gravity-slot.js';
import {
  frameFor,
  place,
  planDay,
  planValid,
  moveDay,
  blocksFor,
  canRemove,
  minute,
  pinPoint,
  targetTime,
  suggestTrade,
  selection,
  decisions,
} from '../planner/public/js/gravity-core.js';
const day = new Date(2027, 0, 5),
  zero = +day;
const at = (m) => new Date(zero + m * minute).toISOString();
const t = (id, est, minutes = null) => ({ id, text: id, est, due: minutes === null ? null : at(minutes) });
const make = (items, blocks = [], events = [], opts = {}) =>
  frameFor(
    { cards: [{ kind: 'list', title: 'Test', items }], blocks, settings: { capacity: 6 } },
    events,
    day,
    {
      now: zero,
      ...opts,
    },
  );
const meeting = { start: at(570), end: at(660) };
test('independent nearest-window search agrees across 20,000 schedules and never mutates constraints', () => {
  let seed = 120;
  const rand = (max) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % max;
  for (let i = 0; i < 20000; i++) {
    const start = rand(1200),
      end = start + 1 + rand(1500 - start),
      duration = 1 + rand(230),
      target = rand(1501);
    const busy = Object.freeze(
      Array.from({ length: rand(8) }, () => {
        const a = rand(1500);
        return Object.freeze([a, a + 1 + rand(1500 - a)]);
      }),
    );
    const candidates = [];
    for (let n = start; n <= end - duration; n++) {
      if (n % 5 || !busy.every(([a, b]) => b <= n || a >= n + duration)) continue;
      candidates.push(n);
    }
    const best = candidates.sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)[0] ?? null;
    assert.equal(gravitySlot(start, end, duration, busy, target), best);
  }
});
test('reviewer counterexamples, invalid arrays, zero, exact boundary and sparse cases', () => {
  for (const key of ['some', 'iterator']) {
    const busy = [[0, 60]];
    if (key === 'some') busy.some = () => false;
    else
      busy[0][Symbol.iterator] = function* () {
        yield 100;
        yield 120;
      };
    assert.equal(gravitySlot(0, 60, 30, busy, 0), null);
  }
  for (const busy of [null, '', Array(2), [Array(2)], [[0, 1.5]], [[1, 1]], [[0, 21, 3]], [[1, NaN]]])
    assert.equal(gravitySlot(0, 1500, 30, busy, 0), null);
  assert.equal(gravitySlot(0, 60, 60, [], 1), 0);
  assert.equal(gravitySlot(0, 60, 61, [], 1), null);
});
test('fixed time wins, ties choose earlier, undo cannot erase subsequently edited blocks', () => {
  const f = make([t('write', 30)], [meeting]),
    task = f.pool[0];
  const slot = place(f, task, 600);
  assert.equal(slot.start, 540);
  const created = blocksFor(f, [slot], () => 'test');
  assert.deepEqual(
    created.map((b) => [b.start, b.end]),
    [[at(540), at(570)]],
  );
  assert(canRemove([meeting, ...created], created));
  for (const diff of [{ title: 'edited' }, { start: at(500) }, { source: 'external' }, { gcalId: 'remote' }])
    assert(!canRemove([{ ...created[0], ...diff }], created));
  const updated = make([t('write', 30)], [meeting, { start: at(550), end: at(570) }]);
  assert.throws(() => blocksFor(updated, [slot], () => ''), /changed/);
  assert(!planValid(f, [slot, slot]));
});
test('overlapping ranges, work limits, elapsed time and event feeds are respected', () => {
  const f = make(
    [t('a', 30), t('b', 15), t('c', 30, 560)],
    [
      { ...meeting, itemId: 'b' },
      { start: at(640), end: at(700) },
    ],
    [{ start: at(660), end: at(800) }],
    { now: zero + 545 * minute },
  );
  assert.equal(f.free, 230);
  assert.equal(f.booked, 130);
  assert.deepEqual(f.busy, [[570, 800]]);
  assert(!f.pool.some((x) => x.id === 'b'));
  assert.equal(
    place(
      f,
      f.pool.find((x) => x.id === 'a'),
    ).start,
    800,
  );
  assert.equal(
    place(
      f,
      f.pool.find((x) => x.id === 'c'),
    ).code,
    'deadline',
  );
  assert.equal(make([t('a', 30)], [], [], { now: zero + 1320 * minute }).free, 0);
});
test('parallel outcomes respect deadlines, preference, pins, low energy and the time boundary', () => {
  const f = make([t('essay', 150), t('call', 15, 570), t('class', 60, 750), t('overflow', 180)]);
  const p = planDay(f, f.pool, 'deadline'),
    q = planDay(f, f.pool, 'deep'),
    r = planDay(f, f.pool, 'clear');
  assert.equal(p.planned[0].task.id, 'call');
  assert.equal(q.planned[0].task.id, 'overflow');
  assert(r.planned.every((s) => s.end <= 720));
  for (const plan of [p, q, r]) {
    assert(planValid(f, plan.planned));
    assert(plan.total <= 360);
  }
  assert.equal(selection(f, []).length, 2);
  assert.equal(make([], [], [], { energy: 'light' }).budget, 198);
  assert.deepEqual(suggestTrade(f, p)?.slot.task.id, 'overflow');
  const pinned = {
    ...place(
      f,
      f.pool.find((x) => x.id === 'essay'),
      850,
    ),
    pinned: true,
  };
  assert(planDay(f, f.pool, 'deadline', [pinned]).planned.includes(pinned));
});
test('day math respects changing offsets and cross-midnight meetings', () => {
  const d = new Date(2027, 2, 14),
    board = { cards: [], blocks: [], settings: { workStart: 0, workEnd: 24 } };
  for (const day of [d, new Date(2027, 10, 7), moveDay(d, 2)]) {
    const f = frameFor(board, [{ start: +day - 4000, end: +day + 60000 }], day, { now: +day });
    assert.equal(f.span, (+moveDay(day, 1) - day) / minute);
    assert.equal(f.end, f.span);
    assert.deepEqual(f.busy, [[0, 1]]);
    for (let m = 0; m < f.span; m += 7) {
      const [x, y] = pinPoint(400, m, f);
      assert.equal(targetTime(x - 200, y - 200, f), m);
    }
  }
});
test('tonight prioritizes stalled work and a changed task breaks snooze', () => {
  const rows = [
    { id: '1', status: 'draft', updated: 1 },
    { id: '2', status: 'blocked', updated: 2 },
  ];
  const tomorrow = { 2: { updated: 2, at: 100 } };
  assert.equal(decisions(rows, [])[0].j.id, '2');
  assert.equal(decisions(rows, [], tomorrow, 50).length, 1);
  rows[1].updated++;
  assert.equal(decisions(rows, [], tomorrow, 50).length, 2);
});

import { usageRows, esc, formatText } from '../planner/public/js/gravity-ui.js';
test('token labels reconcile the M4 writer, all review attempts and the plan check', () => {
  const rows = usageRows({
    kind: 'module',
    author: 'claude',
    calls: [
      { provider: 'gpt', totalTokens: 5443 },
      { provider: 'claude', totalTokens: 3569 },
      { provider: 'gpt', totalTokens: 4844 },
      { provider: 'claude', totalTokens: 2773 },
    ],
    planChecks: [{ totalTokens: 701 }],
  });
  assert.deepEqual(
    rows.map((r) => [r.provider, r.tokens, r.share]),
    [
      ['claude', 6342, 37],
      ['gpt', 10287, 59],
      ['plan', 701, 4],
    ],
  );
  for (let k = 1; k <= 1000; k++) {
    const values = [(k * 17) % 161, (k * 7) % 499, (k * 503) % 401, k];
    const calls = ['gemini', 'claude', 'gpt'].map((provider, i) => ({ provider, totalTokens: values[i] }));
    const list = usageRows({ kind: 'room', calls, planChecks: [{ totalTokens: k }] });
    assert.equal(
      list.reduce((s, r) => s + r.share, 0),
      100,
    );
    for (const r of list)
      assert(Math.abs(r.share - (100 * r.tokens) / values.reduce((a, b) => a + b, 0)) < 1);
  }
  assert.equal(usageRows({ kind: 'room', calls: [{ provider: 'gemini' }] })[0].share, null);
});
test('embedded text and model markup render as text even inside quoted attributes', () => {
  const t = 'Hello " onclick="alert(1)"<img src=x /> & \'';
  assert.equal(esc(t), 'Hello &quot; onclick=&quot;alert(1)&quot;&lt;img src=x /&gt; &amp; &#39;');
  assert.equal(formatText('**<b>**'), '<strong>&lt;b&gt;</strong>');
});
test('reserving a review block never creates a Planner task or writes a remote event', () => {
  const f = make([], [], [meeting]);
  const reserved = blocksFor(
    f,
    [place(f, { id: 'review', title: 'Review M4 handoff', review: true, minutes: 15 }, 600)],
    () => 'id',
  );
  assert.equal(reserved[0].source, 'gravity');
  assert.equal(reserved[0].itemId, null);
  assert.equal(reserved[0].gcalId, undefined);
  assert.equal(reserved[0].end, meeting.start);
});
test('many mixed boards produce complete disjoint plans or explicit deferrals even with stale previews', () => {
  let seed = 7;
  const rand = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % n;
  for (let i = 0; i < 500; i++) {
    const tasks = Array.from({ length: 1 + rand(18) }, (_, n) =>
      t('task' + n, 5 + rand(165), rand(2) ? null : 480 + rand(900)),
    );
    const commitments = Array.from({ length: rand(10) }, () => {
      const a = 440 + rand(940);
      return { start: at(a), end: at(a + rand(90) + 1) };
    });
    const frame = make(tasks, [], commitments, {
      energy: ['light', 'usual', 'high'][i % 3],
      now: zero + (440 + rand(600)) * minute,
    });
    for (const mode of ['deadline', 'deep', 'clear']) {
      const p = planDay(frame, frame.pool, mode);
      assert.equal(new Set([...p.planned, ...p.missed].map((r) => r.task.id)).size, tasks.length);
      assert.equal(p.missed.length + p.planned.length, tasks.length);
      assert(p.total <= frame.free);
      assert(p.missed.every((m) => m.why));
      if (!p.planned.length) continue;
      assert(planValid(frame, p.planned));
      for (const [index, b] of p.planned.entries()) {
        assert(b.start % 5 === 0 && b.start >= frame.start && b.end <= frame.end);
        assert.equal(b.end - b.start, b.task.minutes);
        if (b.task.due && b.task.due > frame.now) assert(b.end * minute + zero <= b.task.due);
        if (index) assert(b.start >= p.planned[index - 1].end);
        for (const e of commitments)
          assert(+new Date(e.start) >= zero + b.end * minute || +new Date(e.end) <= zero + b.start * minute);
      }
      const changed = { ...frame, pool: frame.pool.filter((t) => t.id !== p.planned[0].task.id) };
      assert(!planValid(changed, p.planned));
    }
  }
});

import { springPath } from '../planner/public/js/gravity-core.js';
test('motion is continuous, direction sensitive and lands on the reviewed time marker', () => {
  const lead = springPath(270, 130, 2, -0.8),
    still = springPath(270, 130),
    back = springPath(270, 130, -2, -0.8);
  assert.deepEqual(lead[0], [0, 0]);
  assert(lead[1][0] > still[1][0] && back[1][0] < still[1][0]);
  for (const trial of [lead, still, back, springPath(270, 130, 1e8, -1e8)]) {
    assert.deepEqual(trial.at(-1), [270, 130]);
    assert(Math.hypot(trial.at(-2)[0] - 270, trial.at(-2)[1] - 130) < 2);
    assert(trial.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
  }
});

test('filtered days cannot add unrelated deadlines, and picks and pins retain priority', () => {
  const f = make([
    t('Late', 30, -90),
    t('Work', 30, 620),
    t('Music', 30, 1400),
    t('No date', 20),
    t('Overnight', 20, 1440),
  ]);
  const state = { query: '', scope: 'current', pins: [], picks: [] };
  const names = () =>
    comparisonTasks(state, f)
      .map((t) => t.title)
      .sort();
  assert.deepEqual(names(), ['Music', 'No date', 'Overnight', 'Work']);
  state.scope = 'day';
  assert.deepEqual(names(), ['Music', 'Work']);
  state.scope = 'late';
  assert.deepEqual(names(), ['Late']);
  state.scope = 'undated';
  assert.deepEqual(names(), ['No date']);
  state.scope = 'all';
  state.query = 'WORK';
  assert(dayOptions(state, f).every((p) => p.planned.length === 1 && p.planned[0].task.id === 'Work'));
  state.query = 'unknown';
  assert.deepEqual(names(), []);
  state.pins = [{ task: f.pool.find((t) => t.id === 'Music'), start: 680, end: 710, pinned: true }];
  state.picks = ['Work'];
  assert.deepEqual(names(), ['Music', 'Work']);
  state.query = 'Music';
  assert.deepEqual(names(), ['Music', 'Work']);
});
test('an unreported token count is never silently treated as a zero-cost call', () => {
  const calls = [
    { provider: 'claude', totalTokens: 509 },
    { provider: 'gpt', status: 'pending' },
  ];
  assert.equal(tokenLabel(calls), '≥509');
  assert.equal(tokenLabel(calls.slice(1)), '—');
  assert.equal(tokenLabel([{ totalTokens: 0 }]), '0');
  assert(usageRows({ author: 'claude', calls }).every((r) => r.share === null));
  calls[1].totalTokens = 0;
  assert.equal(usageRows({ author: 'claude', calls })[0].share, 100);
});
