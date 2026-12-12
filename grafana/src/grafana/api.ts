import { getBackendSrv, getDataSourceSrv } from '@grafana/runtime';
import { DashboardSummary, DatasourceOption, GrafanaAlertItem, TargetInfo } from '../types';

export interface ParsedSeriesPoint {
  labels: Record<string, string>;
  ms: number[];
  v: number[];
}

interface RawFrame {
  schema?: {
    name?: string;
    fields?: Array<{
      name?: string;
      type?: string;
      labels?: Record<string, string>;
    }>;
  };
  data?: {
    values?: unknown[][];
  };
}

interface DsQueryResponse {
  results?: Record<
    string,
    {
      error?: string;
      frames?: RawFrame[];
    }
  >;
}

const PROM_LIKE_RE = /prometheus|victoriametrics|mimir|thanos|cortex/i;

export function listPrometheusDatasources(): DatasourceOption[] {
  try {
    const srv = getDataSourceSrv();
    const list = srv.getList({ metrics: true }) || [];
    return list
      .filter((ds) => PROM_LIKE_RE.test(ds.type || '') || PROM_LIKE_RE.test(ds.name || ''))
      .map((ds) => ({
        uid: ds.uid,
        name: ds.name,
        type: ds.type,
        isDefault: Boolean(ds.isDefault),
      }));
  } catch {
    return [];
  }
}

function parseFrames(frames: RawFrame[] | undefined): ParsedSeriesPoint[] {
  if (!Array.isArray(frames) || !frames.length) {
    return [];
  }
  const out: ParsedSeriesPoint[] = [];

  for (const frame of frames) {
    const fields = frame?.schema?.fields;
    const values = frame?.data?.values;
    if (!Array.isArray(fields) || !Array.isArray(values) || !fields.length || !values.length) {
      continue;
    }

    let timeIdx = fields.findIndex((f) => f.type === 'time' || f.name === 'Time');
    if (timeIdx < 0) {
      timeIdx = 0;
    }
    const timeCol = values[timeIdx];
    if (!Array.isArray(timeCol) || !timeCol.length) {
      continue;
    }

    for (let fi = 0; fi < fields.length; fi++) {
      if (fi === timeIdx) {
        continue;
      }
      const field = fields[fi];
      if (field.type && field.type !== 'number') {
        continue;
      }
      const valCol = values[fi];
      if (!Array.isArray(valCol)) {
        continue;
      }
      const ms: number[] = [];
      const v: number[] = [];
      const n = Math.min(timeCol.length, valCol.length);
      for (let r = 0; r < n; r++) {
        const rawT = Number(timeCol[r]);
        const rawV = Number(valCol[r]);
        if (!Number.isFinite(rawT) || !Number.isFinite(rawV)) {
          continue;
        }
        // Grafana frames use ms timestamps; handle seconds defensively
        const ts = rawT < 1e12 ? rawT * 1000 : rawT;
        ms.push(ts);
        v.push(rawV);
      }
      if (ms.length > 0) {
        out.push({
          labels: { ...(field.labels || {}) },
          ms,
          v,
        });
      }
    }
  }
  return out;
}

export interface BatchQueryInput {
  refId: string;
  expr: string;
  stepSec?: number;
}

export async function queryBatch(
  dsUid: string,
  dsType: string,
  queries: BatchQueryInput[],
  mode: 'instant' | 'range',
  fromMs?: number,
  toMs?: number
): Promise<Record<string, ParsedSeriesPoint[]>> {
  const resultMap: Record<string, ParsedSeriesPoint[]> = {};
  if (!dsUid || !queries.length) {
    return resultMap;
  }

  const now = toMs ?? Date.now();
  const start = fromMs ?? now - 5 * 60 * 1000;
  const CHUNK_SIZE = 16;

  for (let i = 0; i < queries.length; i += CHUNK_SIZE) {
    const chunk = queries.slice(i, i + CHUNK_SIZE);
    const payload = {
      queries: chunk.map((q) => {
        const step = Math.max(1, Math.round(q.stepSec ?? 15));
        return {
          refId: q.refId,
          datasource: { uid: dsUid, type: dsType || 'prometheus' },
          expr: q.expr,
          instant: mode === 'instant',
          range: mode === 'range',
          format: 'time_series',
          interval: `${step}s`,
          intervalMs: step * 1000,
          maxDataPoints: 600,
        };
      }),
      from: String(start),
      to: String(now),
    };

    try {
      const resp = (await getBackendSrv().post('/api/ds/query', payload)) as DsQueryResponse;
      if (resp?.results) {
        for (const [refId, res] of Object.entries(resp.results)) {
          if (res?.frames) {
            resultMap[refId] = parseFrames(res.frames);
          }
        }
      }
    } catch {
      // Isolate batch failure so one bad query/datasource never breaks the whole terminal
    }
  }

  return resultMap;
}

export async function queryInstantScalars(
  dsUid: string,
  dsType: string,
  items: Array<{ refId: string; expr: string; scale?: number }>
): Promise<Record<string, number>> {
  const res = await queryBatch(
    dsUid,
    dsType,
    items.map((x) => ({ refId: x.refId, expr: x.expr })),
    'instant'
  );
  const out: Record<string, number> = {};
  for (const item of items) {
    const pts = res[item.refId];
    if (!pts || !pts.length) {
      continue;
    }
    const lastSeries = pts[0];
    const lastVal = lastSeries.v[lastSeries.v.length - 1];
    if (Number.isFinite(lastVal)) {
      out[item.refId] = lastVal * (item.scale ?? 1);
    }
  }
  return out;
}

export async function fetchMetricNames(dsUid: string, dsType: string): Promise<string[]> {
  // 1. Try Prometheus proxy label endpoint (fast, works when user has proxy access)
  try {
    const resp = (await getBackendSrv().get(
      `/api/datasources/proxy/uid/${encodeURIComponent(dsUid)}/api/v1/label/__name__/values`
    )) as { status?: string; data?: string[] };
    if (Array.isArray(resp?.data) && resp.data.length > 0) {
      return resp.data;
    }
  } catch {
    // Fallback below if proxy is restricted (403/404)
  }

  // 2. Fallback via /api/ds/query (works for Viewer/locked-down Grafana)
  try {
    const res = await queryBatch(
      dsUid,
      dsType,
      [{ refId: 'names', expr: 'count by (__name__) ({__name__!=""})' }],
      'instant'
    );
    const names = (res.names || [])
      .map((s) => s.labels.__name__)
      .filter((n): n is string => Boolean(n));
    if (names.length > 0) {
      return Array.from(new Set(names)).sort();
    }
  } catch {
    // Ignore
  }

  return [];
}

export async function fetchTargetsSummary(dsUid: string, dsType: string): Promise<TargetInfo[]> {
  const res = await queryBatch(
    dsUid,
    dsType,
    [
      { refId: 'up', expr: 'up' },
      { refId: 'dur', expr: 'scrape_duration_seconds' },
    ],
    'instant'
  );

  const durMap = new Map<string, number>();
  for (const s of res.dur || []) {
    const key = `${s.labels.job || ''}\0${s.labels.instance || ''}`;
    const v = s.v[s.v.length - 1];
    if (Number.isFinite(v)) {
      durMap.set(key, v * 1000);
    }
  }

  const targets: TargetInfo[] = [];
  for (const s of res.up || []) {
    const job = s.labels.job || 'unknown';
    const instance = s.labels.instance || s.labels.name || 'default';
    const v = s.v[s.v.length - 1];
    targets.push({
      job,
      instance,
      up: v >= 1,
      scrapeDurationMs: durMap.get(`${job}\0${instance}`),
    });
  }
  return targets;
}

export async function fetchFiringAlerts(): Promise<GrafanaAlertItem[]> {
  try {
    const list = (await getBackendSrv().get(
      '/api/alertmanager/grafana/api/v2/alerts?active=true'
    )) as Array<{
      fingerprint?: string;
      labels?: Record<string, string>;
      annotations?: Record<string, string>;
      status?: { state?: string };
    }>;
    if (!Array.isArray(list)) {
      return [];
    }
    return list
      .filter((a) => a.status?.state === 'active')
      .map((a) => ({
        key: a.fingerprint || a.labels?.alertname || Math.random().toString(36),
        name: a.labels?.alertname || 'Grafana Alert',
        state: a.status?.state || 'active',
        summary: a.annotations?.summary || a.annotations?.description,
      }));
  } catch {
    return [];
  }
}

export async function listDashboards(): Promise<DashboardSummary[]> {
  try {
    const items = (await getBackendSrv().get('/api/search?type=dash-db&limit=100')) as Array<{
      uid?: string;
      title?: string;
      folderTitle?: string;
      tags?: string[];
    }>;
    if (!Array.isArray(items)) {
      return [];
    }
    return items
      .filter((d) => Boolean(d.uid && d.title))
      .map((d) => ({
        uid: String(d.uid),
        title: String(d.title),
        folderTitle: d.folderTitle,
        tags: Array.isArray(d.tags) ? d.tags : [],
      }));
  } catch {
    return [];
  }
}

export async function fetchDashboardByUid(uid: string): Promise<Record<string, unknown> | null> {
  try {
    const res = (await getBackendSrv().get(`/api/dashboards/uid/${encodeURIComponent(uid)}`)) as {
      dashboard?: Record<string, unknown>;
    };
    return res?.dashboard || null;
  } catch {
    return null;
  }
}
