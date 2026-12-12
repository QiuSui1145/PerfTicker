import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppRootProps } from '@grafana/data';
import {
  CustomMetricConfig,
  DashboardSummary,
  DatasourceOption,
  FlowItem,
  MetricDef,
  PluginJsonData,
  SeriesData,
  TapeEvent,
  TargetInfo,
} from '../types';
import { PERFTICKER_CSS } from '../styles/perfticker.css';
import { chgClass, colorOf, deltaText, fmt } from '../engine/format';
import { MAX_TICKS, mergePoints } from '../engine/candles';
import { drawMainChart, drawSparkline } from '../engine/chart';
import { EcoState, initialEcoState, stepEconomy } from '../engine/economy';
import { collectTapeEvents } from '../engine/tape';
import { createDemoSnapshot, DEMO_METRICS, stepDemoValues } from '../engine/demo';
import {
  fetchDashboardByUid,
  fetchFiringAlerts,
  fetchMetricNames,
  fetchTargetsSummary,
  listDashboards,
  listPrometheusDatasources,
  queryBatch,
  queryInstantScalars,
} from '../grafana/api';
import { discoverLiveMarket, ScopeFilter } from '../grafana/discovery';
import { extractMetricsFromDashboard } from '../grafana/dashboardSync';
import { MetricPickerModal } from './MetricPickerModal';

const INTERVALS = [5000, 10000, 15000, 30000, 60000];
const PERIODS = [
  { ms: 10000, label: '10秒K' },
  { ms: 30000, label: '30秒K' },
  { ms: 60000, label: '1分K' },
  { ms: 300000, label: '5分K' },
  { ms: 900000, label: '15分K' },
  { ms: 3600000, label: '1时K' },
];

const STORAGE_CUSTOM = 'pt_grafana_custom_metrics_v1';
const STORAGE_DASH = 'pt_grafana_imported_dash_v1';
const STORAGE_ECO = 'pt_grafana_eco_total_v1';

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const RootPage: React.FC<AppRootProps<PluginJsonData>> = ({ meta }) => {
  const jsonData = meta?.jsonData || {};

  // ── Scope & Plugin CSS injection (removed cleanly on unmount) ─────────────
  useEffect(() => {
    let styleEl = document.getElementById('pt-grafana-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'pt-grafana-style';
      styleEl.textContent = PERFTICKER_CSS;
      document.head.appendChild(styleEl);
    }
    return () => {
      const el = document.getElementById('pt-grafana-style');
      if (el) {
        el.remove();
      }
    };
  }, []);

  // ── Viewport height fit inside Grafana chrome / kiosk ─────────────────────
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [boxHeight, setBoxHeight] = useState<number>(720);
  useEffect(() => {
    const updateHeight = () => {
      if (!rootRef.current) {
        return;
      }
      const rect = rootRef.current.getBoundingClientRect();
      const avail = Math.max(580, Math.floor(window.innerHeight - Math.max(0, rect.top)));
      setBoxHeight(avail);
    };
    updateHeight();
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  // ── Datasources, Dashboards & Controls ────────────────────────────────────
  const [datasources, setDatasources] = useState<DatasourceOption[]>([]);
  const [dsUid, setDsUid] = useState<string>('');
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [scopeJob, setScopeJob] = useState<string>('');

  const [intervalMs, setIntervalMs] = useState<number>(jsonData.defaultIntervalMs || 10000);
  const [periodMs, setPeriodMs] = useState<number>(60000);
  const [upRed, setUpRed] = useState<boolean>(jsonData.defaultUpRed ?? true);
  const [dark, setDark] = useState<boolean>(true);
  const [paused, setPaused] = useState<boolean>(false);
  const [ecoOn, setEcoOn] = useState<boolean>(true);
  const [bottomTab, setBottomTab] = useState<'market' | 'targets'>('market');
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);

  // ── Market State ──────────────────────────────────────────────────────────
  const [autoMetrics, setAutoMetrics] = useState<MetricDef[]>([]);
  const [dashboardMetrics, setDashboardMetrics] = useState<MetricDef[]>([]);
  const [importedDashUids, setImportedDashUids] = useState<string[]>(() =>
    loadJsonStorage<string[]>(STORAGE_DASH, jsonData.defaultDashboardUid ? [jsonData.defaultDashboardUid] : [])
  );
  const [customConfigs, setCustomConfigs] = useState<CustomMetricConfig[]>(() =>
    loadJsonStorage<CustomMetricConfig[]>(STORAGE_CUSTOM, jsonData.customMetrics || [])
  );

  const [dashboards, setDashboards] = useState<DashboardSummary[]>([]);
  const [metricNames, setMetricNames] = useState<string[]>([]);
  const [targets, setTargets] = useState<TargetInfo[]>([]);

  const [series, setSeries] = useState<Record<string, SeriesData>>({});
  const [values, setValues] = useState<Record<string, number>>({});
  const [openMap, setOpenMap] = useState<Record<string, number>>({});
  const [highMap, setHighMap] = useState<Record<string, number>>({});
  const [lowMap, setLowMap] = useState<Record<string, number>>({});
  const [prevMap, setPrevMap] = useState<Record<string, number>>({});
  const [selectedCode, setSelectedCode] = useState<string>('000001');

  const [tape, setTape] = useState<TapeEvent[]>([]);
  const [eco, setEco] = useState<EcoState>(() => initialEcoState(Number(localStorage.getItem(STORAGE_ECO) || 0)));
  const [sampleCostMs, setSampleCostMs] = useState<number | null>(null);
  const [tickCount, setTickCount] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string>('初始化中…');
  const [clockText, setClockText] = useState<string>('--:--:--');
  const [search, setSearch] = useState<string>('');
  const [sortCfg, setSortCfg] = useState<{ key: string; desc: boolean }>({ key: 'code', desc: false });

  // ── Refs for animation, canvas & stale-async protection ───────────────────
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const marqueeRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const hoverRef = useRef<{ x: number | null; y: number | null }>({ x: null, y: null });
  const genRef = useRef<number>(0);
  const prevTargetStateRef = useRef<Map<string, boolean>>(new Map());
  const prevAlertKeysRef = useRef<Set<string>>(new Set());
  const lastEventAtRef = useRef<Map<string, number>>(new Map());

  // Combined active metric catalog
  const metrics = useMemo<MetricDef[]>(() => {
    if (demoMode) {
      return DEMO_METRICS;
    }
    const customDefs: MetricDef[] = customConfigs.map((c) => ({
      code: c.code,
      name: c.name,
      group: c.group || '自选定制',
      unit: c.unit || '',
      decimals: c.decimals ?? 2,
      title: c.expr,
      expr: c.expr,
      scale: c.scale ?? 1,
      source: 'custom',
    }));
    const merged = [...autoMetrics, ...dashboardMetrics, ...customDefs];
    // Guarantee at least 1 index slot if dashboard/custom only
    if (merged.length > 0 && !merged.some((m) => m.isIndex)) {
      merged.slice(0, 8).forEach((m) => {
        m.isIndex = true;
      });
    }
    return merged;
  }, [demoMode, autoMetrics, dashboardMetrics, customConfigs]);

  const byCode = useMemo(() => {
    const map: Record<string, MetricDef> = {};
    for (const m of metrics) {
      map[m.code] = m;
    }
    return map;
  }, [metrics]);

  const selectedMetric = byCode[selectedCode] || metrics[0];
  const activeDs = datasources.find((d) => d.uid === dsUid);

  // Persist custom metrics & imported dashboard UIDs
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM, JSON.stringify(customConfigs));
    } catch {
      // ignore quota error
    }
  }, [customConfigs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DASH, JSON.stringify(importedDashUids));
    } catch {
      // ignore quota error
    }
  }, [importedDashUids]);

  // ── 1. Boot: Discover datasources & dashboards ────────────────────────────
  useEffect(() => {
    const dsList = listPrometheusDatasources();
    setDatasources(dsList);
    const preferred =
      dsList.find((d) => d.uid === jsonData.defaultDatasourceUid) ||
      dsList.find((d) => d.isDefault) ||
      dsList[0];

    if (preferred) {
      setDsUid(preferred.uid);
      setDemoMode(false);
    } else {
      setDemoMode(true);
      setStatusMsg('未检测到 Prometheus 数据源 · 已启用演示行情');
    }

    listDashboards().then((list) => {
      setDashboards(list);
    });
  }, [jsonData.defaultDatasourceUid]);

  // ── 2. Load imported dashboards when UIDs change ──────────────────────────
  useEffect(() => {
    if (demoMode || !importedDashUids.length) {
      setDashboardMetrics([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const collected: MetricDef[] = [];
      let codeCursor = 800001;
      for (const uid of importedDashUids) {
        const dash = await fetchDashboardByUid(uid);
        if (dash && !cancelled) {
          const extracted = extractMetricsFromDashboard(dash, codeCursor);
          collected.push(...extracted);
          codeCursor += extracted.length + 10;
        }
      }
      if (!cancelled) {
        setDashboardMetrics(collected);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [demoMode, importedDashUids]);

  // ── 3. Helper: ingest range frames into series + OHLC summary ─────────────
  const ingestSeriesBatch = useCallback(
    (batch: Record<string, SeriesData>, metricList: MetricDef[]) => {
      setSeries((prev) => {
        const next = { ...prev };
        for (const [code, incoming] of Object.entries(batch)) {
          next[code] = mergePoints(prev[code], incoming.ms, incoming.v, MAX_TICKS);
        }
        return next;
      });
      setValues((prev) => {
        const next = { ...prev };
        const oNext: Record<string, number> = {};
        const hNext: Record<string, number> = {};
        const lNext: Record<string, number> = {};
        const pNext: Record<string, number> = {};
        for (const m of metricList) {
          const incoming = batch[m.code];
          if (!incoming || !incoming.v.length) {
            continue;
          }
          const latest = incoming.v[incoming.v.length - 1];
          pNext[m.code] = prev[m.code] ?? incoming.v[Math.max(0, incoming.v.length - 2)] ?? latest;
          next[m.code] = latest;
          const head = incoming.v.slice(0, Math.min(20, incoming.v.length));
          oNext[m.code] = head.reduce((a, b) => a + b, 0) / head.length;
          hNext[m.code] = Math.max(...incoming.v);
          lNext[m.code] = Math.min(...incoming.v);
        }
        setPrevMap((p) => ({ ...p, ...pNext }));
        setOpenMap((o) => ({ ...oNext, ...o }));
        setHighMap((h) => {
          const merged = { ...h };
          for (const [k, v] of Object.entries(hNext)) {
            merged[k] = merged[k] != null ? Math.max(merged[k], v) : v;
          }
          return merged;
        });
        setLowMap((l) => {
          const merged = { ...l };
          for (const [k, v] of Object.entries(lNext)) {
            merged[k] = merged[k] != null ? Math.min(merged[k], v) : v;
          }
          return merged;
        });
        return next;
      });
    },
    []
  );

  // ── 4. Discover & Backfill when Datasource or Job Filter changes ──────────
  useEffect(() => {
    const gen = ++genRef.current;

    if (demoMode) {
      const snap = createDemoSnapshot(Date.now(), 140, 5000);
      setTargets(snap.targets);
      setAutoMetrics([]);
      setSeries({});
      setValues({});
      setOpenMap({});
      setHighMap({});
      setLowMap({});
      setPrevMap({});
      ingestSeriesBatch(snap.series, DEMO_METRICS);
      setSelectedCode(DEMO_METRICS[0].code);
      setStatusMsg('演示行情运行中');
      setTickCount(1);
      return;
    }

    if (!dsUid || !activeDs) {
      return;
    }

    (async () => {
      setStatusMsg(`正在探测 ${activeDs.name} 指标…`);
      const t0 = performance.now();
      const scope: ScopeFilter = scopeJob ? { job: scopeJob } : {};
      const [tgtList, names] = await Promise.all([
        fetchTargetsSummary(dsUid, activeDs.type),
        fetchMetricNames(dsUid, activeDs.type),
      ]);
      if (gen !== genRef.current) {
        return;
      }

      setTargets(tgtList);
      setMetricNames(names);

      const { metrics: discovered } = await discoverLiveMarket(dsUid, activeDs.type, names, tgtList, scope);
      if (gen !== genRef.current) {
        return;
      }

      setAutoMetrics(discovered);
      setSeries({});
      setValues({});
      setOpenMap({});
      setHighMap({});
      setLowMap({});
      setPrevMap({});

      if (discovered.length > 0) {
        setSelectedCode((cur) => (discovered.some((m) => m.code === cur) ? cur : discovered[0].code));
      }

      // Backfill last 45m for sparklines & initial candles in one batched range call
      const allToBackfill = discovered.slice(0, 48);
      if (allToBackfill.length > 0) {
        const toMs = Date.now();
        const fromMs = toMs - 45 * 60 * 1000;
        const raw = await queryBatch(
          dsUid,
          activeDs.type,
          allToBackfill.map((m) => ({ refId: m.code, expr: m.expr, stepSec: 15 })),
          'range',
          fromMs,
          toMs
        );
        if (gen !== genRef.current) {
          return;
        }
        const converted: Record<string, SeriesData> = {};
        for (const m of allToBackfill) {
          const pts = raw[m.code];
          if (pts && pts.length > 0) {
            const s = pts[0];
            const sc = m.scale ?? 1;
            converted[m.code] = { ms: s.ms, v: s.v.map((val) => val * sc) };
          }
        }
        ingestSeriesBatch(converted, allToBackfill);
      }

      setSampleCostMs(Math.round(performance.now() - t0));
      setStatusMsg(`实时采样 · ${activeDs.name}`);
      setTickCount(1);
    })();
  }, [demoMode, dsUid, activeDs, scopeJob, ingestSeriesBatch]);

  // ── 5. Dense backfill for selected stock when switching stock/period ──────
  useEffect(() => {
    if (demoMode || !dsUid || !activeDs || !selectedMetric) {
      return;
    }
    let cancelled = false;
    const stepSec = Math.max(5, Math.round(periodMs / 4000));
    const spanMs = Math.max(30 * 60 * 1000, periodMs * 160);
    const toMs = Date.now();
    const fromMs = toMs - spanMs;

    (async () => {
      const raw = await queryBatch(
        dsUid,
        activeDs.type,
        [{ refId: selectedMetric.code, expr: selectedMetric.expr, stepSec }],
        'range',
        fromMs,
        toMs
      );
      if (cancelled) {
        return;
      }
      const pts = raw[selectedMetric.code];
      if (pts && pts.length > 0) {
        const s = pts[0];
        const sc = selectedMetric.scale ?? 1;
        ingestSeriesBatch(
          { [selectedMetric.code]: { ms: s.ms, v: s.v.map((val) => val * sc) } },
          [selectedMetric]
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [demoMode, dsUid, activeDs, selectedMetric?.code, selectedMetric?.expr, periodMs, ingestSeriesBatch]);

  // ── 6. Live Polling Loop ──────────────────────────────────────────────────
  useEffect(() => {
    if (paused) {
      return;
    }

    const pollOnce = async () => {
      const t0 = performance.now();
      const nowMs = Date.now();

      if (demoMode) {
        setValues((prev) => {
          const nextVals = stepDemoValues(prev);
          setPrevMap(prev);
          const batch: Record<string, SeriesData> = {};
          for (const m of DEMO_METRICS) {
            batch[m.code] = { ms: [nowMs], v: [nextVals[m.code]] };
          }
          setSeries((sPrev) => {
            const sNext = { ...sPrev };
            for (const m of DEMO_METRICS) {
              sNext[m.code] = mergePoints(sPrev[m.code], [nowMs], [nextVals[m.code]], MAX_TICKS);
            }
            const evs = collectTapeEvents({
              metrics: DEMO_METRICS,
              values: nextVals,
              series: sNext,
              targets,
              prevTargetState: prevTargetStateRef.current,
              alerts: [],
              prevAlertKeys: prevAlertKeysRef.current,
              lastEventAt: lastEventAtRef.current,
              nowMs,
            });
            if (evs.length > 0) {
              setTape((tp) => [...evs, ...tp].slice(0, 60));
            }
            return sNext;
          });
          setHighMap((h) => {
            const nh = { ...h };
            for (const m of DEMO_METRICS) {
              nh[m.code] = nh[m.code] != null ? Math.max(nh[m.code], nextVals[m.code]) : nextVals[m.code];
            }
            return nh;
          });
          setLowMap((l) => {
            const nl = { ...l };
            for (const m of DEMO_METRICS) {
              nl[m.code] = nl[m.code] != null ? Math.min(nl[m.code], nextVals[m.code]) : nextVals[m.code];
            }
            return nl;
          });
          if (ecoOn) {
            setEco((e) => stepEconomy(e, DEMO_METRICS, nextVals, intervalMs / 1000));
          }
          return nextVals;
        });
        setSampleCostMs(Math.round((performance.now() - t0) * 10) / 10);
        setTickCount((c) => c + 1);
        return;
      }

      if (!dsUid || !activeDs || !metrics.length) {
        return;
      }

      const [scalars, tgtList, alerts] = await Promise.all([
        queryInstantScalars(
          dsUid,
          activeDs.type,
          metrics.map((m) => ({ refId: m.code, expr: m.expr, scale: m.scale ?? 1 }))
        ),
        fetchTargetsSummary(dsUid, activeDs.type),
        fetchFiringAlerts(),
      ]);

      setTargets(tgtList);
      setValues((prev) => {
        const nextVals = { ...prev, ...scalars };
        setPrevMap(prev);
        setSeries((sPrev) => {
          const sNext = { ...sPrev };
          for (const [code, val] of Object.entries(scalars)) {
            sNext[code] = mergePoints(sPrev[code], [nowMs], [val], MAX_TICKS);
          }
          const evs = collectTapeEvents({
            metrics,
            values: nextVals,
            series: sNext,
            targets: tgtList,
            prevTargetState: prevTargetStateRef.current,
            alerts,
            prevAlertKeys: prevAlertKeysRef.current,
            lastEventAt: lastEventAtRef.current,
            nowMs,
          });
          if (evs.length > 0) {
            setTape((tp) => [...evs, ...tp].slice(0, 60));
          }
          return sNext;
        });
        setOpenMap((o) => {
          const no = { ...o };
          for (const [code, val] of Object.entries(scalars)) {
            if (no[code] == null) {
              no[code] = val;
            }
          }
          return no;
        });
        setHighMap((h) => {
          const nh = { ...h };
          for (const [code, val] of Object.entries(scalars)) {
            nh[code] = nh[code] != null ? Math.max(nh[code], val) : val;
          }
          return nh;
        });
        setLowMap((l) => {
          const nl = { ...l };
          for (const [code, val] of Object.entries(scalars)) {
            nl[code] = nl[code] != null ? Math.min(nl[code], val) : val;
          }
          return nl;
        });
        if (ecoOn) {
          setEco((e) => {
            const nextEco = stepEconomy(e, metrics, nextVals, intervalMs / 1000);
            try {
              localStorage.setItem(STORAGE_ECO, nextEco.total.toFixed(2));
            } catch {
              // ignore
            }
            return nextEco;
          });
        }
        return nextVals;
      });

      setSampleCostMs(Math.round((performance.now() - t0) * 10) / 10);
      setTickCount((c) => c + 1);
      setStatusMsg(`实时采样 · ${activeDs.name}`);
    };

    const timer = window.setInterval(pollOnce, intervalMs);
    return () => window.clearInterval(timer);
  }, [paused, demoMode, dsUid, activeDs, metrics, intervalMs, ecoOn, targets]);

  // ── 7. Clock & Animation Frame (Main K-line Canvas + Marquee) ──────────────
  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      setClockText(
        `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
      );
    };
    updateClock();
    const t = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let rafId = 0;
    let marqueeX = 0;

    const frame = () => {
      drawMainChart(mainCanvasRef.current, tipRef.current, {
        metric: selectedMetric,
        series: selectedMetric ? series[selectedMetric.code] : undefined,
        periodMs,
        intervalMs,
        upRed,
        dark,
        hoverX: hoverRef.current.x,
        hoverY: hoverRef.current.y,
      });

      const mq = marqueeRef.current;
      if (mq && mq.scrollWidth > 0) {
        marqueeX -= 0.55;
        if (-marqueeX > mq.scrollWidth / 2) {
          marqueeX = 0;
        }
        mq.style.transform = `translateX(${marqueeX}px)`;
      }
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [selectedMetric, series, periodMs, intervalMs, upRed, dark]);

  // ── 8. Draw Sparklines after tick updates ─────────────────────────────────
  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    root.querySelectorAll<HTMLCanvasElement>('canvas[data-spark]').forEach((cv) => {
      const code = cv.dataset.spark;
      if (!code) {
        return;
      }
      const v = values[code];
      const o = openMap[code] ?? v ?? 0;
      const d = (v ?? 0) - o;
      drawSparkline(cv, series[code]?.v.slice(-90), colorOf(d, upRed));
    });
  }, [series, values, openMap, upRed, metrics, bottomTab, search, sortCfg]);

  // ── 9. Keyboard Shortcuts (safe inside inputs/selects) ────────────────────
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || '';
      const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);

      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === 'Escape') {
        if (pickerOpen) {
          setPickerOpen(false);
          return;
        }
        if (document.activeElement === searchInputRef.current) {
          setSearch('');
          searchInputRef.current?.blur();
        }
        return;
      }
      if (inField) {
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const p = PERIODS[Number(e.key) - 1];
        if (p) {
          setPeriodMs(p.ms);
        }
      } else if (e.key.toLowerCase() === 'c') {
        setUpRed((u) => !u);
      } else if (e.key.toLowerCase() === 'e') {
        setEcoOn((x) => !x);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen]);

  // ── Derived View Models ───────────────────────────────────────────────────
  const jobs = useMemo(() => {
    return Array.from(new Set(targets.map((t) => t.job).filter(Boolean))).sort();
  }, [targets]);

  const indexMetrics = useMemo(() => {
    const idx = metrics.filter((m) => m.isIndex);
    return (idx.length > 0 ? idx : metrics).slice(0, 8);
  }, [metrics]);

  const groupedWatch = useMemo(() => {
    const groups: Array<{ group: string; items: MetricDef[] }> = [];
    const map = new Map<string, MetricDef[]>();
    for (const m of metrics) {
      let arr = map.get(m.group);
      if (!arr) {
        arr = [];
        map.set(m.group, arr);
        groups.push({ group: m.group, items: arr });
      }
      arr.push(m);
    }
    return groups;
  }, [metrics]);

  // 主力动向：实时按板块/活跃度展示 Top 10 排行
  const flowList = useMemo<FlowItem[]>(() => {
    const selGroup = selectedMetric?.group;
    // Prefer bandwidth / latency / load items in same group if >=3, otherwise top movers across market
    const sameGroup = metrics.filter((m) => m.group === selGroup && values[m.code] != null);
    const pool = sameGroup.length >= 3 ? sameGroup : metrics.filter((m) => values[m.code] != null);
    const scored = pool
      .map((m) => {
        const v = values[m.code] ?? 0;
        const o = openMap[m.code] ?? v;
        const pct = o ? ((v - o) / Math.abs(o)) * 100 : 0;
        return {
          id: m.code,
          name: m.name,
          value: v,
          unit: m.unit,
          decimals: m.decimals,
          pct,
          score: Math.abs(v) > 0 ? Math.abs(pct) + (m.unit === '%' || m.unit === 'Mbps' ? v * 0.2 : 0) : 0,
          metricCode: m.code,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    return scored;
  }, [metrics, selectedMetric, values, openMap]);

  const maxFlowVal = useMemo(() => Math.max(...flowList.map((x) => Math.abs(x.value)), 1), [flowList]);

  const marketRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = metrics
      .filter((m) => !q || m.name.toLowerCase().includes(q) || m.code.includes(q) || m.group.toLowerCase().includes(q))
      .map((m) => {
        const v = values[m.code] ?? null;
        const o = openMap[m.code] ?? v;
        const d = v != null && o != null ? v - o : null;
        const pct = d != null && o ? (d / Math.abs(o)) * 100 : null;
        return {
          m,
          v,
          d,
          pct,
          hi: highMap[m.code] ?? null,
          lo: lowMap[m.code] ?? null,
        };
      });

    list.sort((a, b) => {
      const { key, desc } = sortCfg;
      let cmp = 0;
      if (key === 'code') {
        cmp = a.m.code.localeCompare(b.m.code);
      } else if (key === 'name') {
        cmp = a.m.name.localeCompare(b.m.name);
      } else if (key === 'group') {
        cmp = a.m.group.localeCompare(b.m.group);
      } else if (key === 'v') {
        cmp = (a.v ?? -Infinity) - (b.v ?? -Infinity);
      } else if (key === 'd') {
        cmp = (a.d ?? -Infinity) - (b.d ?? -Infinity);
      } else if (key === 'pct') {
        cmp = (a.pct ?? -Infinity) - (b.pct ?? -Infinity);
      }
      return desc ? -cmp : cmp;
    });
    return list;
  }, [metrics, search, values, openMap, highMap, lowMap, sortCfg]);

  const marqueeItems = useMemo(() => {
    return metrics.slice(0, 12).map((m) => {
      const v = values[m.code];
      const o = openMap[m.code] ?? v;
      const d = v != null && o != null ? v - o : null;
      return `${m.name} ${fmt(v, m.decimals)}${m.unit} (${deltaText(d, m)})`;
    });
  }, [metrics, values, openMap]);

  const handleSort = (key: string) => {
    setSortCfg((prev) => (prev.key === key ? { key, desc: !prev.desc } : { key, desc: key !== 'code' && key !== 'name' }));
  };

  const handleToggleDashboard = async (dash: DashboardSummary) => {
    setImportedDashUids((prev) =>
      prev.includes(dash.uid) ? prev.filter((u) => u !== dash.uid) : [...prev, dash.uid]
    );
  };

  const existingExprs = useMemo(() => new Set(metrics.map((m) => m.expr)), [metrics]);

  // Selected quote stats
  const selVal = selectedMetric ? values[selectedMetric.code] : undefined;
  const selOpen = selectedMetric ? openMap[selectedMetric.code] ?? selVal : undefined;
  const selDelta = selVal != null && selOpen != null ? selVal - selOpen : null;
  const selPct = selDelta != null && selOpen ? (selDelta / Math.abs(selOpen)) * 100 : 0;
  const selHi = selectedMetric ? highMap[selectedMetric.code] : undefined;
  const selLo = selectedMetric ? lowMap[selectedMetric.code] : undefined;
  const selPrev = selectedMetric ? prevMap[selectedMetric.code] ?? selVal : undefined;
  const selSamples = selectedMetric ? series[selectedMetric.code]?.v.length ?? 0 : 0;

  return (
    <div
      ref={rootRef}
      className={`pt-root ${dark ? '' : 'pt-light'}`}
      style={{ height: `${boxHeight}px` }}
    >
      <div className="pt-app">
        {/* ── Titlebar ── */}
        <header className="pt-titlebar">
          <div className="pt-brand">
            <span className="pt-logo">PT</span>
            <b>性能行情终端</b>
          </div>

          <select
            className="pt-select"
            title="选择 Prometheus 数据源"
            value={demoMode ? '__demo__' : dsUid}
            onChange={(e) => {
              if (e.target.value === '__demo__') {
                setDemoMode(true);
              } else {
                setDemoMode(false);
                setDsUid(e.target.value);
                setScopeJob('');
              }
            }}
          >
            {datasources.map((d) => (
              <option key={d.uid} value={d.uid}>
                {d.name} ({d.type})
              </option>
            ))}
            <option value="__demo__">演示行情 (离线模拟)</option>
          </select>

          {!demoMode && jobs.length > 0 && (
            <select
              className="pt-select"
              title="按 Prometheus Job 板块过滤"
              value={scopeJob}
              onChange={(e) => setScopeJob(e.target.value)}
            >
              <option value="">全部 Job ({jobs.length})</option>
              {jobs.map((j) => (
                <option key={j} value={j}>
                  job={j}
                </option>
              ))}
            </select>
          )}

          <div className="pt-tstat">
            <i className={`pt-dot ${paused ? 'off' : ''}`} />
            <span>{paused ? '已暂停' : statusMsg}</span>
            {sampleCostMs != null && <span>{sampleCostMs}ms/帧</span>}
            {demoMode && <span className="pt-badge-demo">DEMO</span>}
          </div>

          <div className="pt-tbtns">
            <div className="pt-seg">
              {INTERVALS.map((ms) => (
                <button
                  key={ms}
                  type="button"
                  className={intervalMs === ms ? 'on' : ''}
                  onClick={() => setIntervalMs(ms)}
                >
                  {ms >= 60000 ? '1m' : `${ms / 1000}s`}
                </button>
              ))}
            </div>
            <button type="button" className="pt-tbtn on" onClick={() => setPickerOpen(true)}>
              选股/看板
            </button>
            <button
              type="button"
              className={`pt-tbtn ${paused ? 'on' : ''}`}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? '继续' : '暂停'}
            </button>
            <button
              type="button"
              className={`pt-tbtn ${ecoOn ? 'on' : ''}`}
              onClick={() => setEcoOn((x) => !x)}
            >
              营收
            </button>
            <button
              type="button"
              className={`pt-tbtn ${upRed ? 'on' : ''}`}
              onClick={() => setUpRed((u) => !u)}
            >
              {upRed ? '红涨' : '绿涨'}
            </button>
            <button type="button" className="pt-tbtn" onClick={() => setDark((d) => !d)}>
              {dark ? '深色' : '浅色'}
            </button>
            <span className="pt-clock">{clockText}</span>
          </div>
        </header>

        {/* ── 8-Slot Top Indices Bar ── */}
        <section className="pt-indices">
          {indexMetrics.map((m) => {
            const v = values[m.code];
            const o = openMap[m.code] ?? v;
            const d = v != null && o != null ? v - o : null;
            return (
              <div
                key={m.code}
                className={`pt-idx ${selectedMetric?.code === m.code ? 'sel' : ''}`}
                onClick={() => setSelectedCode(m.code)}
                title={m.title}
              >
                <div className="k">{m.indexLabel || m.name}</div>
                <div className="v">{fmt(v, m.decimals)}</div>
                <div className={`d ${chgClass(d, upRed)}`}>{deltaText(d, m)}</div>
                <canvas data-spark={m.code} width={136} height={40} />
              </div>
            );
          })}
        </section>

        {/* ── 3-Column Main Grid ── */}
        <main className="pt-grid">
          {/* Left: Watchlist */}
          <aside className="pt-panel">
            <div className="pt-ph">
              自选行情 <span className="sub">{metrics.length} 项</span>
            </div>
            <div className="pt-watch-list">
              {groupedWatch.map((grp) => (
                <React.Fragment key={grp.group}>
                  <div className="pt-grp">{grp.group}</div>
                  {grp.items.map((m) => {
                    const v = values[m.code];
                    const o = openMap[m.code] ?? v;
                    const d = v != null && o != null ? v - o : null;
                    const cls = chgClass(d, upRed);
                    return (
                      <div
                        key={m.code}
                        className={`pt-wrow ${selectedMetric?.code === m.code ? 'sel' : ''}`}
                        onClick={() => setSelectedCode(m.code)}
                        title={m.expr}
                      >
                        <span className="n">
                          <small>{m.code}</small>
                          {m.name}
                        </span>
                        <canvas className="sp" data-spark={m.code} width={72} height={30} />
                        <span className={`p ${cls}`}>{fmt(v, m.decimals)}</span>
                        <span className={`c ${cls}`}>{deltaText(d, m)}</span>
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </aside>

          {/* Center: Quote Header + K-Line Canvas + Economy */}
          <section className="pt-center">
            <div className="pt-panel pt-quote">
              <div className="pt-q-top">
                <div>
                  <div className="pt-q-code">
                    <span>{selectedMetric?.code || '------'}</span>
                    {selectedMetric?.expr && (
                      <span
                        className="pt-q-expr"
                        title={`PromQL: ${selectedMetric.expr} (点击复制)`}
                        onClick={() => navigator.clipboard?.writeText(selectedMetric.expr)}
                      >
                        {selectedMetric.expr}
                      </span>
                    )}
                  </div>
                  <div className="pt-q-name">
                    {selectedMetric?.name || '等待自选指标'}
                    {selectedMetric?.unit ? (
                      <span style={{ fontSize: 11, color: 'var(--fade)', marginLeft: 8, fontWeight: 400 }}>
                        ({selectedMetric.unit})
                      </span>
                    ) : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 2 }}>
                    <span className={`pt-q-price ${chgClass(selDelta, upRed)}`}>
                      {fmt(selVal, selectedMetric?.decimals ?? 2)}
                    </span>
                    <span className={`pt-q-chg ${chgClass(selDelta, upRed)}`}>
                      {selectedMetric ? `${deltaText(selDelta, selectedMetric)}   ${selPct >= 0 ? '+' : ''}${selPct.toFixed(2)}%` : '—'}
                    </span>
                  </div>
                </div>

                <div className="pt-q-fields">
                  <div className="pt-qf">
                    <div className="k">今开</div>
                    <div className="v">{fmt(selOpen, selectedMetric?.decimals ?? 2)}</div>
                  </div>
                  <div className="pt-qf">
                    <div className="k">最高</div>
                    <div className="v up">{fmt(selHi, selectedMetric?.decimals ?? 2)}</div>
                  </div>
                  <div className="pt-qf">
                    <div className="k">最低</div>
                    <div className="v down">{fmt(selLo, selectedMetric?.decimals ?? 2)}</div>
                  </div>
                  <div className="pt-qf">
                    <div className="k">昨收</div>
                    <div className="v">{fmt(selPrev, selectedMetric?.decimals ?? 2)}</div>
                  </div>
                  <div className="pt-qf">
                    <div className="k">样本量</div>
                    <div className="v">{selSamples}</div>
                  </div>
                </div>
              </div>

              <div className="pt-periods">
                <div className="pt-seg">
                  {PERIODS.map((p) => (
                    <button
                      key={p.ms}
                      type="button"
                      className={periodMs === p.ms ? 'on' : ''}
                      onClick={() => setPeriodMs(p.ms)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--fade)', fontFamily: 'var(--mono)' }}>
                  MA5/10/20 · 实心蜡烛
                </span>
              </div>
            </div>

            <div className="pt-panel pt-chart">
              <canvas
                ref={mainCanvasRef}
                onMouseMove={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  hoverRef.current = { x: e.clientX - r.left, y: e.clientY - r.top };
                }}
                onMouseLeave={() => {
                  hoverRef.current = { x: null, y: null };
                }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  const r = e.currentTarget.getBoundingClientRect();
                  hoverRef.current = { x: t.clientX - r.left, y: t.clientY - r.top };
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  const r = e.currentTarget.getBoundingClientRect();
                  hoverRef.current = { x: t.clientX - r.left, y: t.clientY - r.top };
                }}
              />
              <div className="pt-tip" ref={tipRef} />
            </div>

            {ecoOn && (
              <div className="pt-panel pt-eco">
                <div className="pt-ph">
                  营收中心 <span className="sub">算力经营 · 活跃维度自动折算</span>
                  <span className="sub" style={{ marginLeft: 'auto' }}>
                    本时段 {Math.floor(eco.elapsedSec / 60)} 分 · 峰值 ¥{eco.peak.toFixed(0)}
                  </span>
                </div>
                <div className="pt-eco-body">
                  <div>
                    <div className="pt-eco-k">累计营收</div>
                    <div className={`pt-eco-total ${eco.total >= 0 ? 'up' : 'down'}`}>
                      ¥ {eco.total >= 0 ? '' : '-'}
                      {Math.abs(eco.total).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="pt-eco-k">每秒净收</div>
                    <div
                      className={`pt-eco-total ${eco.netPerSec >= 0 ? 'up' : 'down'}`}
                      style={{ fontSize: 15 }}
                    >
                      {eco.netPerSec >= 0 ? '+' : ''}
                      {eco.netPerSec.toFixed(2)} 元/s
                    </div>
                  </div>
                  <div className="pt-eco-bars">
                    {eco.dims.map((d) => (
                      <div key={d.key} className={`pt-ebar ${d.active ? '' : 'dimmed'}`}>
                        <div className="lb">
                          <span>{d.name}</span>
                          <span>{d.active ? `${d.loadPct.toFixed(0)}%` : '—'}</span>
                        </div>
                        <div className="tr">
                          <div className="fl" style={{ width: `${d.loadPct}%` }} />
                          <div className="be" style={{ left: `${d.be}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Right: Top 10 Flow + Event Tape */}
          <aside className="pt-right">
            <div className="pt-panel pt-flow">
              <div className="pt-ph">
                主力动向 <span className="sub">Top 10 · 异动与活跃度</span>
              </div>
              <div className="pt-flow-list">
                {flowList.map((item, i) => {
                  const w = Math.max(3, Math.min(100, (Math.abs(item.value) / maxFlowVal) * 100));
                  const rkCls = i === 0 ? 'g1' : i === 1 ? 'g2' : i === 2 ? 'g3' : '';
                  return (
                    <div
                      key={item.id}
                      className="pt-frow"
                      onClick={() => item.metricCode && setSelectedCode(item.metricCode)}
                    >
                      <div className="bar" style={{ width: `${w}%` }} />
                      <span className={`rk ${rkCls}`}>{i + 1}</span>
                      <span className="nm">{item.name}</span>
                      <span className="pc">
                        {fmt(item.value, item.decimals)}
                        {item.unit}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-panel pt-tape">
              <div className="pt-ph">
                逐笔成交 <span className="sub">告警与异动流水</span>
              </div>
              <div className="pt-tape-list">
                {tape.length === 0 ? (
                  <div style={{ padding: '12px 10px', fontSize: 11, color: 'var(--fade)' }}>
                    盘面平稳 · 监测目标上下线 / 阈值突破 / 放量异动中…
                  </div>
                ) : (
                  tape.map((e) => (
                    <div className="pt-trow" key={e.k}>
                      <span className="tm">{e.t}</span>
                      <span className={`ic ${e.dir > 0 ? 'up' : e.dir < 0 ? 'down' : ''}`}>
                        {e.dir > 0 ? '▲' : e.dir < 0 ? '▼' : '·'}
                      </span>
                      <span className="tx" title={e.txt}>
                        {e.txt}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </main>

        {/* ── Bottom Full Market / Targets Table ── */}
        <section className="pt-panel pt-procs">
          <div className="pt-ph">
            <div className="pt-seg">
              <button
                type="button"
                className={bottomTab === 'market' ? 'on' : ''}
                onClick={() => setBottomTab('market')}
              >
                沪深个股列表 ({marketRows.length})
              </button>
              <button
                type="button"
                className={bottomTab === 'targets' ? 'on' : ''}
                onClick={() => setBottomTab('targets')}
              >
                采集目标 Targets ({targets.length})
              </button>
            </div>
            <input
              ref={searchInputRef}
              placeholder="搜索代码 / 名称 / 板块   (Ctrl+F)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="pt-ptable">
            {bottomTab === 'market' ? (
              <>
                <div className="pt-phead">
                  <span onClick={() => handleSort('code')}>
                    代码{sortCfg.key === 'code' ? (sortCfg.desc ? '↓' : '↑') : ''}
                  </span>
                  <span onClick={() => handleSort('name')}>
                    名称{sortCfg.key === 'name' ? (sortCfg.desc ? '↓' : '↑') : ''}
                  </span>
                  <span onClick={() => handleSort('group')}>
                    板块{sortCfg.key === 'group' ? (sortCfg.desc ? '↓' : '↑') : ''}
                  </span>
                  <span onClick={() => handleSort('v')}>
                    现价{sortCfg.key === 'v' ? (sortCfg.desc ? '↓' : '↑') : ''}
                  </span>
                  <span onClick={() => handleSort('d')}>
                    涨跌{sortCfg.key === 'd' ? (sortCfg.desc ? '↓' : '↑') : ''}
                  </span>
                  <span onClick={() => handleSort('pct')}>
                    涨幅%{sortCfg.key === 'pct' ? (sortCfg.desc ? '↓' : '↑') : ''}
                  </span>
                  <span>最高 / 最低</span>
                  <span>走势</span>
                </div>
                {marketRows.map(({ m, v, d, pct, hi, lo }) => {
                  const cls = chgClass(d, upRed);
                  return (
                    <div
                      key={m.code}
                      className={`pt-prow ${selectedMetric?.code === m.code ? 'sel' : ''}`}
                      onClick={() => setSelectedCode(m.code)}
                    >
                      <span className="pid">{m.code}</span>
                      <span className="pn" title={m.expr}>
                        {m.name}
                      </span>
                      <span className="grp-tag">{m.group}</span>
                      <span className={cls}>
                        {fmt(v, m.decimals)}
                        {m.unit}
                      </span>
                      <span className={cls}>{deltaText(d, m)}</span>
                      <span className={cls}>{pct != null ? `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : '—'}</span>
                      <span style={{ fontSize: 10, color: 'var(--dim)' }}>
                        {fmt(hi, m.decimals)}/{fmt(lo, m.decimals)}
                      </span>
                      <canvas data-spark={m.code} width={116} height={28} />
                    </div>
                  );
                })}
              </>
            ) : (
              <>
                <div className="pt-tgt-head">
                  <span>JOB</span>
                  <span>INSTANCE</span>
                  <span>状态</span>
                  <span>SCRAPE 耗时</span>
                </div>
                {targets.map((t, idx) => (
                  <div className="pt-tgt-row" key={`${t.job}-${t.instance}-${idx}`}>
                    <span style={{ color: 'var(--txt-hi2)' }}>{t.job}</span>
                    <span style={{ color: 'var(--dim)' }}>{t.instance}</span>
                    <span className={t.up ? (upRed ? 'up' : 'down') : 'down'}>{t.up ? '● UP' : '○ DOWN'}</span>
                    <span>{t.scrapeDurationMs != null ? `${t.scrapeDurationMs.toFixed(1)} ms` : '—'}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>

        {/* ── Bottom Status & Marquee Bar ── */}
        <footer className="pt-statusbar">
          <span>
            {paused ? '暂停' : '采样'} {(intervalMs / 1000).toFixed(0)}s · #{tickCount}
          </span>
          <span>
            标的 <b>{metrics.length}</b> · 在线目标{' '}
            <b>
              {targets.filter((t) => t.up).length}/{targets.length}
            </b>{' '}
            · 快捷键: 空格暂停 / 1-6周期 / C红绿 / E营收
          </span>
          <div className="pt-marquee">
            <div className="pt-mq" ref={marqueeRef}>
              {marqueeItems.concat(marqueeItems).map((txt, idx) => (
                <React.Fragment key={idx}>
                  <span>{txt}</span>
                  <span className="sep">/</span>
                </React.Fragment>
              ))}
            </div>
          </div>
        </footer>
      </div>

      <MetricPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        dashboards={dashboards}
        importedDashboardUids={importedDashUids}
        onToggleDashboard={handleToggleDashboard}
        metricNames={metricNames}
        existingExprs={existingExprs}
        customMetrics={customConfigs}
        onAddCustomMetric={(cfg) => setCustomConfigs((prev) => [...prev, cfg])}
        onRemoveCustomMetric={(code) => setCustomConfigs((prev) => prev.filter((c) => c.code !== code))}
        onJumpToCode={(code) => setSelectedCode(code)}
        activeMetrics={metrics}
      />
    </div>
  );
};
