export function pickFocus(rows, minutes, energy) {
  if (!Array.isArray(rows) || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return null;
  if (energy !== "light" && energy !== "usual" && energy !== "high") return null;

  const limit = Math.min(minutes, energy === "light" ? 25 : energy === "usual" ? 60 : 1440);
  let best = null;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row === null || typeof row !== "object" || Array.isArray(row)) continue;
    if (!["id", "minutes", "priority", "due"].every((key) => Object.hasOwn(row, key))) continue;

    const { id, minutes: duration, priority, due } = row;
    if (typeof id !== "string" || id.trim() === "") continue;
    if (!Number.isInteger(duration) || duration < 1 || duration > limit) continue;
    if (!Number.isInteger(priority) || priority < 0 || priority > 3) continue;
    if (due !== null && (!Number.isSafeInteger(due) || due < 0)) continue;

    let better = best === null || priority > best.priority;
    if (!better && priority === best.priority) {
      if (due !== best.due) {
        better = due !== null && (best.due === null || due < best.due);
      } else {
        better = energy === "high" ? duration > best.minutes : duration < best.minutes;
      }
    }

    if (better) best = { id, minutes: duration, priority, due };
  }

  return best === null ? null : best.id;
}
