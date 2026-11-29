import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheSize, cached, dedupe, invalidate } from './queryCache';

describe('dedupe', () => {
  it('coalesces reads that start in the same tick', async () => {
    const loader = vi.fn(async () => 'value');
    const [a, b, c] = await Promise.all([dedupe('k', loader), dedupe('k', loader), dedupe('k', loader)]);
    expect([a, b, c]).toEqual(['value', 'value', 'value']);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('lets a later call run again once the first settles', async () => {
    const loader = vi.fn(async () => 'value');
    await dedupe('k', loader);
    await dedupe('k', loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('cached', () => {
  beforeEach(() => invalidate());

  it('serves a second call from the cache within the TTL', async () => {
    const loader = vi.fn(async () => 'value');
    await cached('k', 60_000, loader);
    await cached('k', 60_000, loader);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('re-reads after the TTL expires', async () => {
    const loader = vi.fn(async () => 'value');
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    await cached('k', 100, loader);
    now.mockReturnValue(1_050);
    await cached('k', 100, loader);
    expect(loader).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_200);
    await cached('k', 100, loader);
    expect(loader).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it('never caches a failed read', async () => {
    const failing = vi.fn(async () => {
      throw new Error('db down');
    });
    await expect(cached('k', 60_000, failing)).rejects.toThrow('db down');
    // The failure must not poison the entry: the next caller tries again.
    const ok = vi.fn(async () => 'value');
    await expect(cached('k', 60_000, ok)).resolves.toBe('value');
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('keeps distinct keys independent', async () => {
    const a = vi.fn(async () => 'a');
    const b = vi.fn(async () => 'b');
    await cached('a', 60_000, a);
    await cached('b', 60_000, b);
    expect(await cached('a', 60_000, a)).toBe('a');
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });
});

describe('invalidate', () => {
  beforeEach(() => invalidate());

  it('drops one key', async () => {
    const loader = vi.fn(async () => 'value');
    await cached('k', 60_000, loader);
    invalidate('k');
    await cached('k', 60_000, loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('drops every key sharing a prefix', async () => {
    const a = vi.fn(async () => 'a');
    const b = vi.fn(async () => 'b');
    const other = vi.fn(async () => 'o');
    await cached('store-page:a', 60_000, a);
    await cached('store-page:b', 60_000, b);
    await cached('categories', 60_000, other);
    invalidate('store-page');
    await cached('store-page:a', 60_000, a);
    await cached('store-page:b', 60_000, b);
    await cached('categories', 60_000, other);
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it('clears everything with no prefix', async () => {
    const loader = vi.fn(async () => 'value');
    await cached('a', 60_000, loader);
    await cached('b', 60_000, loader);
    expect(cacheSize()).toBe(2);
    invalidate();
    expect(cacheSize()).toBe(0);
  });
});
