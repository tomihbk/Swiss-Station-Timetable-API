import { swissWallTimeToDate } from './swiss-time';

describe('swissWallTimeToDate', () => {
  it('handles winter time (UTC+1)', () => {
    expect(swissWallTimeToDate('2026-12-09T18:30')?.toISOString()).toBe('2026-12-09T17:30:00.000Z');
  });
  it('handles summer time (UTC+2)', () => {
    expect(swissWallTimeToDate('2026-07-01T08:00')?.toISOString()).toBe('2026-07-01T06:00:00.000Z');
  });
  it('handles the day DST starts', () => {
    expect(swissWallTimeToDate('2026-03-29T12:00')?.toISOString()).toBe('2026-03-29T10:00:00.000Z');
  });
  it('rejects garbage', () => {
    expect(swissWallTimeToDate('yesterday')).toBeUndefined();
  });
});
