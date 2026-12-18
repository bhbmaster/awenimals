// Count intervals between real animation frames, in milliseconds. Combat
// clamps its own elapsed time and may run several physics steps per frame.
// Pass null when the tab is hidden. Clear stale readings on suspension too.
export function frameCounter(report) {
  let first, last = null, intervals = 0;
  return (now) => {
    if (now === null || last === null || now <= last || now - last > 1000) {
      if (last !== null) report(null);
      first = last = now;
      intervals = 0;
      return;
    }
    last = now;
    intervals++;
    const elapsed = now - first;
    if (elapsed < 1000) return;
    report(Math.round(1000 * intervals / elapsed));
    first = now;
    intervals = 0;
  };
}
