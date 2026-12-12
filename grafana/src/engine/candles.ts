import { Candle, SeriesData } from '../types';

export const MAX_TICKS = 3600;

export function buildCandles(ms: number[], vs: number[], periodMs: number, maxCandles = 260): Candle[] {
  const out: Candle[] = [];
  if (!ms || !vs || !ms.length || periodMs <= 0) {
    return out;
  }
  const len = Math.min(ms.length, vs.length);
  let bucket = -1;
  let c: Candle | null = null;

  for (let i = 0; i < len; i++) {
    const t = ms[i];
    const v = vs[i];
    if (!Number.isFinite(t) || !Number.isFinite(v)) {
      continue;
    }
    const b = Math.floor(t / periodMs);
    if (!c || b !== bucket) {
      if (c) {
        c.vol = computeCandleVol(c);
        out.push(c);
      }
      c = { b, o: v, h: v, l: v, c: v, count: 1, vol: 1 };
      bucket = b;
    } else {
      if (v > c.h) {
        c.h = v;
      }
      if (v < c.l) {
        c.l = v;
      }
      c.c = v;
      c.count += 1;
    }
  }
  if (c) {
    c.vol = computeCandleVol(c);
    out.push(c);
  }
  return out.length > maxCandles ? out.slice(-maxCandles) : out;
}

function computeCandleVol(c: Candle): number {
  const base = Math.max(Math.abs(c.o), Math.abs(c.c), 1e-6);
  const amp = (c.h - c.l) / base;
  return Math.max(1, c.count * (1 + amp * 25));
}

export function ma(candles: Candle[], n: number): Array<number | null> {
  const out: Array<number | null> = [];
  if (n <= 0) {
    return out;
  }
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].c;
    if (i >= n) {
      sum -= candles[i - n].c;
    }
    out.push(i >= n - 1 ? sum / n : null);
  }
  return out;
}

export function mergePoints(
  existing: SeriesData | undefined,
  incomingMs: number[],
  incomingV: number[],
  maxTicks = MAX_TICKS
): SeriesData {
  const map = new Map<number, number>();
  if (existing) {
    const n = Math.min(existing.ms.length, existing.v.length);
    for (let i = 0; i < n; i++) {
      const t = existing.ms[i];
      const v = existing.v[i];
      if (Number.isFinite(t) && Number.isFinite(v)) {
        map.set(t, v);
      }
    }
  }
  const m = Math.min(incomingMs.length, incomingV.length);
  for (let i = 0; i < m; i++) {
    const t = incomingMs[i];
    const v = incomingV[i];
    if (Number.isFinite(t) && Number.isFinite(v)) {
      map.set(t, v);
    }
  }
  const sorted = Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  const sliced = sorted.length > maxTicks ? sorted.slice(-maxTicks) : sorted;
  const ms: number[] = [];
  const v: number[] = [];
  for (const [t, val] of sliced) {
    ms.push(t);
    v.push(val);
  }
  return { ms, v };
}
