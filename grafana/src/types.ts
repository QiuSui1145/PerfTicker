export type MetricSource = 'auto' | 'dashboard' | 'custom' | 'demo';

export type EcoRole = 'cpu' | 'gpu' | 'mem' | 'disk' | 'net';

export interface MetricDef {
  code: string;
  name: string;
  group: string;
  unit: string;
  decimals: number;
  title: string;
  expr: string;
  scale?: number;
  source: MetricSource;
  isIndex?: boolean;
  indexLabel?: string;
  ecoRole?: EcoRole;
  alertHigh?: number;
  alertLow?: number;
}

export interface SeriesData {
  ms: number[];
  v: number[];
}

export interface Candle {
  b: number; // bucket index = Math.floor(ms / periodMs)
  o: number;
  h: number;
  l: number;
  c: number;
  count: number;
  vol: number;
}

export interface FlowItem {
  id: string;
  name: string;
  sub?: string;
  value: number;
  unit: string;
  decimals: number;
  pct: number;
  metricCode?: string;
}

export interface TapeEvent {
  t: string;
  txt: string;
  dir: -1 | 0 | 1;
  k: string;
}

export interface TargetInfo {
  job: string;
  instance: string;
  up: boolean;
  scrapeDurationMs?: number;
}

export interface DatasourceOption {
  uid: string;
  name: string;
  type: string;
  isDefault?: boolean;
}

export interface DashboardSummary {
  uid: string;
  title: string;
  folderTitle?: string;
  tags: string[];
}

export interface GrafanaAlertItem {
  key: string;
  name: string;
  state: string;
  summary?: string;
}

export interface CustomMetricConfig {
  code: string;
  name: string;
  group: string;
  expr: string;
  unit: string;
  decimals: number;
  scale?: number;
}

export interface PluginJsonData {
  defaultDatasourceUid?: string;
  defaultIntervalMs?: number;
  defaultUpRed?: boolean;
  defaultDashboardUid?: string;
  customMetrics?: CustomMetricConfig[];
}
