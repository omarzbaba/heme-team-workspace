// The map is a grid: one row per case, one column per station, one piece in each square.
export const byNumber = (a, b) => a.n - b.n;
const isFilled = (cell) => Boolean(cell && String(cell.piece ?? '').trim());

/** The short status shown beside a case: "Ready" once every station has a piece, otherwise how many are written. */
export function readiness(ready, total) {
  if (total <= 0) return null;
  return ready >= total ? { text: 'Ready', kind: 'good' } : { text: `${ready} of ${total} written`, kind: 'warn' };
}

export function buildMap(cases, stations, cells) {
  const columns = [...stations].sort(byNumber);
  const lookup = new Map(cells.map((cell) => [`${cell.caseN}:${cell.stationN}`, cell]));
  const rows = [...cases].sort(byNumber).map((c) => ({
    case: c,
    cells: columns.map((s) => {
      const cell = lookup.get(`${c.n}:${s.n}`) ?? null;
      return { stationN: s.n, cell, isKey: c.keyStation === s.n, filled: isFilled(cell) };
    }),
  }));
  const total = rows.length * columns.length;
  const filled = rows.reduce((sum, r) => sum + r.cells.filter((x) => x.filled).length, 0);
  return { columns, rows, counts: { total, filled, gaps: total - filled } };
}
