// Production scope of the first Dayfold change. Deliberately synthetic rows.
// No personal title or calendar event belongs in a worker prompt.
export const title = 'One thing that fits';
export const plannerTitle = 'Suggest one Planner task for the time and energy I have';
export const discussion = [
  'Design one local feature for Dayfold. A person chooses an available window and an energy level. Suggest one task, explain why, and let the person decide whether to add the block. Avoid pressure. The existing planner already checks real openings, deadlines and calendar collisions.',
  'The proposed selector accepts only eligible rows and chooses by priority, earliest deadline, then shorter work on low or steady energy and longer work on high. Low caps a single task at 25 minutes, steady at 60. Ties preserve board order. It must never write to the planner.',
  'Propose a concrete interaction, critique its most important failure mode and name an independent test we should run on the actual device. Keep it short. Use only this synthetic brief.',
].join('\n\n');
const task = (id, minutes, priority = 1, due = null) => ({ id, minutes, priority, due });
const base = task('a', 25);
const med = task('b', 30, 2);
function example(rows, minutes, energy, expected) {
  return { fn: 'pickFocus', args: [rows, minutes, energy], expected };
}
export const cases = [
  example([], 30, 'usual', null),
  example([base, med], 30, 'light', 'a'),
  example([base, med], 30, 'usual', 'b'),
  example([base, med], 24, 'usual', null),
  example([task('max', 60)], 90, 'usual', 'max'),
  example([task('over', 61)], 90, 'usual', null),
  example([task('over', 61)], 90, 'high', 'over'),
  example([task('over', 26)], 90, 'light', null),
  example([base, task('earlier', 25, 1, 44)], 25, 'light', 'earlier'),
  example([task('late', 5, 2, 31), task('soon', 15, 2, 30)], 30, 'usual', 'soon'),
  example([task('early', 5, 1, 0), med], 60, 'usual', 'b'),
  example([base, task('short', 10)], 25, 'usual', 'short'),
  example([base, task('short', 10)], 25, 'high', 'a'),
  example([task('z', 25), base], 25, 'light', 'z'),
  example([base, task('a2', 25)], 25, 'high', 'a'),
  example([null, [], false, {}, base], 30, 'usual', 'a'),
  example([task('  ', 1, 3), task(7, 2, 3), base], 30, 'usual', 'a'),
  example([task('neg', -5, 3), task('str', '8', 3), task('zero', 0, 3), base], 30, 'usual', 'a'),
  example([task('part', 1.5, 3), task('prio', 3, 4), task('text', 10, '3')], 30, 'high', null),
  example([task('bad', 1, 3, -1), task('bad2', 1, 3, '3'), task('bad3', 1, 3, 1.1), base], 30, 'usual', 'a'),
  example([{ id: 'missing', minutes: 1, priority: 3 }, task('ok', 1, 0, 0)], 1, 'light', 'ok'),
  example([task('last', 1440, 3, 9007199254740991)], 1440, 'high', 'last'),
  example([base], 0, 'light', null),
  example([base], 1441, 'high', null),
  example([base], 30.5, 'usual', null),
  example([base], '30', 'usual', null),
  example([base], 30, 'LOW', null),
  example(null, 30, 'light', null),
];
export const step = {
  title: 'Choose one task that fits',
  goal: [
    'Write exactly one named JavaScript ES module export pickFocus(rows, minutes, energy) returning an id string or null. The caller has already checked calendar conflicts. Do not mutate input.',
    'If rows is not an array, minutes is not an integer from 1 to 1440 inclusive, or energy is not one of the exact primitive strings light, usual, high, return null.',
    'Visit array elements in input order. A valid row is a non-null non-array object with its own id (primitive string with nonempty trim), minutes (integer 1..1440), priority (integer 0..3), and due (null or a nonnegative safe integer timestamp). Ignore extra fields. Skip invalid rows, missing fields and tasks longer than the chosen window. In addition, light skips tasks longer than 25 minutes and usual skips those longer than 60. High has no extra cap.',
    'Among remaining rows prefer higher priority first. At equal priority prefer earlier due, with null after every timestamp. At equal due prefer shorter duration for light or usual, longer for high. Keep the first input row on a complete tie. Return the chosen original id unchanged, or null if none.',
  ].join('\n'),
  acceptance:
    'One deterministic pass over ordinary JSON data. No coercion, exceptions on malformed JSON values, input changes, date reads or other side effects. All examples must match and equal candidates must preserve input order.',
  constraint:
    'One pure function, no imports, no tools, no external state, no extra exports. No access to actual boards or calendars.',
  cases,
};
export const contract = () => JSON.stringify(step, null, 2);
export const later =
  'The daily picker respects the user’s chosen energy, keeps their work local and never saves without an explicit action.';
