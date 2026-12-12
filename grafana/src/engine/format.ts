import { MetricDef } from '../types';

export function fmt(v: number | null | undefined, dec = 2): string {
  if (v == null || !Number.isFinite(v)) {
    return '—';
  }
  const a = Math.abs(v);
  if (a >= 10000) {
    return Math.round(v).toLocaleString('en-US');
  }
  return v.toFixed(Math.max(0, dec));
}

export function deltaText(d: number | null | undefined, m: Pick<MetricDef, 'unit' | 'decimals'>): string {
  if (d == null || !Number.isFinite(d)) {
    return '—';
  }
  const sign = d >= 0 ? '+' : '-';
  const a = Math.abs(d);
  if (m.unit === '%') {
    return `${sign}${a.toFixed(2)}pt`;
  }
  if (m.unit === '') {
    return `${sign}${Math.round(a)}`;
  }
  return `${sign}${a.toFixed(m.decimals <= 0 ? 0 : Math.min(2, m.decimals))}${m.unit}`;
}

export function chgClass(d: number | null | undefined, upRed: boolean): 'up' | 'down' | 'flat' {
  if (d == null || !Number.isFinite(d) || Math.abs(d) < 1e-9) {
    return 'flat';
  }
  const up = d > 0;
  return up === upRed ? 'up' : 'down';
}

export function colorOf(d: number | null | undefined, upRed: boolean): string {
  if (d == null || !Number.isFinite(d) || Math.abs(d) < 1e-9) {
    return '#9aa6b8';
  }
  const up = d > 0;
  return up === upRed ? '#ff4d4f' : '#00c08b';
}

export function dur(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) {
    return `${d}天${h}小时`;
  }
  if (h > 0) {
    return `${h}小时${m}分`;
  }
  return `${m}分`;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface MappedUnit {
  unit: string;
  scale: number;
  decimals: number;
}

export function mapGrafanaUnit(rawUnit?: string, exprHint = ''): MappedUnit {
  const u = (rawUnit || '').trim();
  const expr = exprHint.toLowerCase();

  switch (u) {
    case 'percent':
      return { unit: '%', scale: 1, decimals: 1 };
    case 'percentunit':
      return { unit: '%', scale: 100, decimals: 1 };
    case 'bps':
      return { unit: 'Mbps', scale: 1e-6, decimals: 2 };
    case 'binbps':
      return { unit: 'Mbps', scale: 1 / 1048576, decimals: 2 };
    case 'Kbps':
      return { unit: 'Mbps', scale: 1e-3, decimals: 2 };
    case 'Mbps':
      return { unit: 'Mbps', scale: 1, decimals: 2 };
    case 'Bps':
      return { unit: 'MB/s', scale: 1 / 1048576, decimals: 2 };
    case 'binBps':
      return { unit: 'MB/s', scale: 1 / 1048576, decimals: 2 };
    case 'bytes':
    case 'decbytes':
      return { unit: 'GB', scale: 1 / 1073741824, decimals: 2 };
    case 'kbytes':
      return { unit: 'MB', scale: 1 / 1024, decimals: 1 };
    case 'mbytes':
      return { unit: 'MB', scale: 1, decimals: 1 };
    case 'gbytes':
      return { unit: 'GB', scale: 1, decimals: 2 };
    case 'ms':
      return { unit: 'ms', scale: 1, decimals: 1 };
    case 's':
      if (expr.includes('duration') || expr.includes('latency') || expr.includes('rtt')) {
        return { unit: 'ms', scale: 1000, decimals: 1 };
      }
      return { unit: 's', scale: 1, decimals: 2 };
    case 'celsius':
      return { unit: '°C', scale: 1, decimals: 1 };
    case 'hertz':
      return { unit: 'MHz', scale: 1e-6, decimals: 0 };
    case 'ops':
    case 'reqps':
    case 'pps':
      return { unit: '/s', scale: 1, decimals: 1 };
    case 'short':
    case 'none':
      return { unit: '', scale: 1, decimals: 0 };
    default:
      break;
  }

  // Heuristic fallback from PromQL when Grafana panel has no unit configured
  if (expr.includes('percent') || expr.includes('_pct') || expr.includes('100 -')) {
    return { unit: '%', scale: 1, decimals: 1 };
  }
  if (expr.includes('* 8') && expr.includes('bytes')) {
    return { unit: 'Mbps', scale: 1e-6, decimals: 2 };
  }
  if (expr.includes('probe_duration_seconds')) {
    return { unit: 'ms', scale: 1000, decimals: 1 };
  }
  if (expr.includes('_ms')) {
    return { unit: 'ms', scale: 1, decimals: 1 };
  }
  if (expr.includes('bytes') && expr.includes('rate(')) {
    return { unit: 'MB/s', scale: 1 / 1048576, decimals: 2 };
  }
  if (expr.includes('bytes')) {
    return { unit: 'GB', scale: 1 / 1073741824, decimals: 2 };
  }

  return { unit: u && u.length <= 6 ? u : '', scale: 1, decimals: 2 };
}
