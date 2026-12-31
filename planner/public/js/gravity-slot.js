export function gravitySlot(start, end, duration, busy, target) {
  const isMinute = (v) => Number.isInteger(v) && v >= 0 && v <= 1500;

  if (![start, end, duration, target].every(isMinute)) return null;
  if (start >= end || duration === 0 || !Array.isArray(busy)) return null;

  for (let i = 0; i < busy.length; i++) {
    if (!Object.hasOwn(busy, i)) return null;
    const pair = busy[i];
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    if (!Object.hasOwn(pair, 0) || !Object.hasOwn(pair, 1)) return null;
    if (!isMinute(pair[0]) || !isMinute(pair[1]) || pair[0] >= pair[1]) return null;
  }

  let best = null;
  // Adding 0 turns a possible -0 into 0.
  for (let t = Math.ceil(start / 5) * 5 + 0; t + duration <= end; t += 5) {
    let blocked = false;
    // Indexed access only: supplied arrays may override methods or iterators.
    for (let i = 0; i < busy.length; i++) {
      if (t < busy[i][1] && t + duration > busy[i][0]) blocked = true;
    }
    if (blocked) continue;
    // Ascending order with a strict comparison keeps the earlier start on a tie.
    if (best === null || Math.abs(t - target) < Math.abs(best - target)) best = t;
  }
  return best;
}
