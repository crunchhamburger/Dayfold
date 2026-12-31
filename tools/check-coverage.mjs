// Compare the two test sets against independent, deliberate changes to pickFocus.
// Each variant runs in memory. The application and the stored cases stay unchanged.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { cases } from './selector-brief.mjs';
import { holdouts } from './selector-validation.mjs';

const source = readFileSync(new URL('../planner/public/dayfold/reviewed/pickFocus.js', import.meta.url), 'utf8');
const generated = holdouts();
const variants = [
  ['Original'],
  ['Raise the low energy limit to 30 minutes', '? 25 :', '? 30 :'],
  ['Reduce the steady energy limit to 59 minutes', '? 60 :', '? 59 :'],
  ['Prefer shorter tasks on high energy', 'duration > best.minutes', 'duration < best.minutes'],
  ['Treat a zero deadline as missing when comparing', 'due !== null && (best.due', 'Boolean(due) && (best.due'],
  ['Allow whitespace-only IDs', 'id.trim() ===', 'id ==='],
  ['Reject tasks that fit exactly', 'duration > limit', 'duration >= limit'],
  ['Allow fractional minute estimates', '!Number.isInteger(duration)', '!Number.isFinite(duration)'],
  ['Prefer the last task on low or steady energy ties', 'duration < best.minutes', 'duration <= best.minutes'],
];

const results = [];
for (const [change, before, after] of variants) {
  if (before) assert.equal(source.split(before).length, 2, 'Update the replacement for ' + change);
  const code = before ? source.replace(before, after) : source;
  const { pickFocus } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const mismatches = inputs => inputs.filter(({ args, expected }) => pickFocus(...structuredClone(args)) !== expected).length;
  results.push({ change, fixed: mismatches(cases), generated: mismatches(generated) });
}
console.log('Mismatches across %d fixed examples and %d generated inputs', cases.length, generated.length);
console.table(results);
assert.equal(results[0].fixed + results[0].generated, 0, 'The original should pass both suites');
assert(results.slice(1).every(row => row.generated > 0), 'A deliberate change escaped the generated cases');
