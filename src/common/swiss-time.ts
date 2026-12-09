export const SWISS_TZ = 'Europe/Zurich';

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: SWISS_TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Offset of Europe/Zurich from UTC at the given instant, in ms (3_600_000 in winter, 7_200_000 in summer). */
function zurichOffsetMs(instant: number): number {
  const p = Object.fromEntries(fmt.formatToParts(new Date(instant)).map((x) => [x.type, Number(x.value)]));
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * Converts a Swiss wall-clock time "YYYY-MM-DDTHH:mm" to a Date (UTC instant).
 * Returns undefined for malformed input.
 */
export function swissWallTimeToDate(local: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return undefined;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  if (Number.isNaN(guess)) return undefined;
  // two passes handle DST transitions
  let utc = guess - zurichOffsetMs(guess);
  utc = guess - zurichOffsetMs(utc);
  return new Date(utc);
}
