import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  afterEach(() => jest.useRealTimers());

  it('de-duplicates concurrent loads and expires entries', async () => {
    jest.useFakeTimers();
    const cache = new TtlCache<number>(1000);
    const load = jest.fn().mockResolvedValue(1);
    await Promise.all([cache.getOrLoad('a', load), cache.getOrLoad('a', load)]);
    expect(load).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1001);
    await cache.getOrLoad('a', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    const cache = new TtlCache<number>(60_000);
    await expect(cache.getOrLoad('a', () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(cache.getOrLoad('a', () => Promise.resolve(2))).resolves.toBe(2);
  });

  it('evicts the least recently used entry', async () => {
    const cache = new TtlCache<number>(60_000, 2);
    await cache.getOrLoad('a', () => Promise.resolve(1));
    await cache.getOrLoad('b', () => Promise.resolve(2));
    await cache.getOrLoad('a', () => Promise.resolve(99)); // touch a
    await cache.getOrLoad('c', () => Promise.resolve(3)); // evicts b
    expect(await cache.getOrLoad('a', () => Promise.resolve(99))).toBe(1); // still cached
    expect(await cache.getOrLoad('b', () => Promise.resolve(22))).toBe(22); // was evicted, reloads
  });
});
