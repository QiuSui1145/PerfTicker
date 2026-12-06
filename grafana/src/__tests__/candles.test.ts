import { describe, expect, it } from 'vitest';
import { buildCandles, ma, mergePoints } from '../engine/candles';

describe('candles engine', () => {
  it('aggregates ticks into OHLC candles and computes MA', () => {
    const base = 1700000000000;
    const ms = [base, base + 2000, base + 5000, base + 10000, base + 12000, base + 20000];
    const vs = [10, 15, 12, 20, 18, 25];

    const candles = buildCandles(ms, vs, 10000);
    expect(candles).toHaveLength(3);
    expect(candles[0]).toMatchObject({ o: 10, h: 15, l: 10, c: 12, count: 3 });
    expect(candles[1]).toMatchObject({ o: 20, h: 20, l: 18, c: 18, count: 2 });
    expect(candles[2]).toMatchObject({ o: 25, h: 25, l: 25, c: 25, count: 1 });

    const ma2 = ma(candles, 2);
    expect(ma2).toEqual([null, 15, 21.5]);
  });

  it('deduplicates, sorts, and filters non-finite values in mergePoints', () => {
    const merged = mergePoints(
      { ms: [3000, 1000], v: [30, 10] },
      [2000, 3000, 4000],
      [20, 35, Number.NaN],
      10
    );
    expect(merged.ms).toEqual([1000, 2000, 3000]);
    expect(merged.v).toEqual([10, 20, 35]);
  });
});
