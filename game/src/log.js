// Starlight Cartographer — the discovery log.
// One job: remember what the pilot found, in order, newest first, so the
// HUD can show the story of the flight so far.

const MAX_ENTRIES = 7;

/** A fresh, empty log. */
export function createLog() {
  return { entries: [] };
}

/** Add a line. `kind` is 'find', 'info', 'warn' or 'good'. */
export function addLog(log, text, kind) {
  log.entries.unshift({ text, kind: kind || 'info', at: Date.now() });
  if (log.entries.length > MAX_ENTRIES) log.entries.length = MAX_ENTRIES;
}

/** The entries to draw, newest first. */
export function logEntries(log) {
  return log.entries;
}

/** How many discoveries the log holds. */
export function findCount(log) {
  return log.entries.filter((entry) => entry.kind === 'find').length;
}
