import { EcoRole, MetricDef } from '../types';
import { clamp } from './format';

export interface EcoDimension {
  key: EcoRole;
  name: string;
  rate: number;
  be: number;
  loadPct: number;
  active: boolean;
}

export interface EcoState {
  total: number;
  netPerSec: number;
  peak: number;
  elapsedSec: number;
  dims: EcoDimension[];
}

const ECO_META: Array<{ key: EcoRole; name: string; rate: number; be: number }> = [
  { key: 'cpu', name: 'CPU', rate: 22, be: 30 },
  { key: 'gpu', name: 'GPU', rate: 30, be: 28 },
  { key: 'mem', name: '内存', rate: 12, be: 35 },
  { key: 'disk', name: '磁盘', rate: 7.2, be: 25 },
  { key: 'net', name: '网络', rate: 7.2, be: 25 },
];

function normalizeEcoLoad(role: EcoRole, metric: MetricDef, rawVal: number): number {
  if (!Number.isFinite(rawVal) || rawVal < 0) {
    return 0;
  }
  if (metric.unit === '%') {
    return clamp(rawVal, 0, 100);
  }
  if (role === 'net') {
    if (metric.unit === 'Mbps') {
      return clamp((rawVal / 200) * 100, 0, 100);
    }
    return clamp(rawVal * 40, 0, 100);
  }
  if (role === 'disk') {
    return clamp(rawVal / 2, 0, 100);
  }
  return clamp(rawVal, 0, 100);
}

export function stepEconomy(
  prev: EcoState,
  metrics: MetricDef[],
  values: Record<string, number>,
  dtSec: number
): EcoState {
  const bestByRole = new Map<EcoRole, { metric: MetricDef; val: number }>();

  for (const m of metrics) {
    if (!m.ecoRole) {
      continue;
    }
    const v = values[m.code];
    if (v == null || !Number.isFinite(v)) {
      continue;
    }
    const cur = bestByRole.get(m.ecoRole);
    if (!cur || (m.unit === '%' && cur.metric.unit !== '%') || v > cur.val) {
      bestByRole.set(m.ecoRole, { metric: m, val: v });
    }
  }

  let net = 0;
  const dims: EcoDimension[] = [];

  for (const meta of ECO_META) {
    const found = bestByRole.get(meta.key);
    if (!found) {
      dims.push({ ...meta, loadPct: 0, active: false });
      continue;
    }
    const loadPct = normalizeEcoLoad(meta.key, found.metric, found.val);
    const load = loadPct / 100;
    const gross = meta.rate * Math.pow(load, 1.7);
    const idle = meta.rate * Math.pow(meta.be / 100, 1.7);
    net += gross - idle;
    dims.push({ ...meta, loadPct, active: true });
  }

  const nextTotal = prev.total + net * dtSec;
  return {
    total: nextTotal,
    netPerSec: net,
    peak: Math.max(prev.peak, nextTotal),
    elapsedSec: prev.elapsedSec + dtSec,
    dims,
  };
}

export function initialEcoState(savedTotal = 0): EcoState {
  return {
    total: Number.isFinite(savedTotal) ? savedTotal : 0,
    netPerSec: 0,
    peak: Math.max(0, Number.isFinite(savedTotal) ? savedTotal : 0),
    elapsedSec: 0,
    dims: ECO_META.map((m) => ({ ...m, loadPct: 0, active: false })),
  };
}
