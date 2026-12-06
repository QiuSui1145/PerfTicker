import { MetricDef, SeriesData, TargetInfo } from '../types';

export const DEMO_METRICS: MetricDef[] = [
  {
    code: '000001',
    name: 'CPU 综合负载',
    group: '指数',
    unit: '%',
    decimals: 1,
    title: '演示节点 CPU 实时利用率',
    expr: 'demo_cpu_usage',
    source: 'demo',
    isIndex: true,
    indexLabel: 'CPU负载',
    ecoRole: 'cpu',
    alertHigh: 85,
  },
  {
    code: '000002',
    name: '物理内存占用',
    group: '指数',
    unit: '%',
    decimals: 1,
    title: '演示节点物理内存占用率',
    expr: 'demo_mem_usage',
    source: 'demo',
    isIndex: true,
    indexLabel: '内存占用',
    ecoRole: 'mem',
    alertHigh: 90,
  },
  {
    code: '600036',
    name: 'WAN 宽带下行',
    group: '网络路由',
    unit: 'Mbps',
    decimals: 2,
    title: '出口宽带接收速率',
    expr: 'demo_wan_rx_mbps',
    source: 'demo',
    isIndex: true,
    indexLabel: '宽带下行',
    ecoRole: 'net',
  },
  {
    code: '600037',
    name: 'WAN 宽带上行',
    group: '网络路由',
    unit: 'Mbps',
    decimals: 2,
    title: '出口宽带发送速率',
    expr: 'demo_wan_tx_mbps',
    source: 'demo',
    isIndex: true,
    indexLabel: '宽带上行',
  },
  {
    code: '600519',
    name: 'GPU 核心频率',
    group: '图形',
    unit: 'MHz',
    decimals: 0,
    title: 'GPU 实时核心频率',
    expr: 'demo_gpu_clock',
    source: 'demo',
    isIndex: true,
    indexLabel: 'GPU频率',
  },
  {
    code: '600521',
    name: 'GPU 算力负载',
    group: '图形',
    unit: '%',
    decimals: 1,
    title: 'GPU 渲染/计算引擎占用',
    expr: 'demo_gpu_util',
    source: 'demo',
    isIndex: true,
    indexLabel: 'GPU负载',
    ecoRole: 'gpu',
  },
  {
    code: '300750',
    name: '专线 RTT 延迟',
    group: '链路探测',
    unit: 'ms',
    decimals: 1,
    title: '出口网关探测延迟',
    expr: 'demo_rtt_ms',
    source: 'demo',
    isIndex: true,
    indexLabel: '链路延迟',
    alertHigh: 180,
  },
  {
    code: '000301',
    name: 'PF 并发连接',
    group: '网络路由',
    unit: '',
    decimals: 0,
    title: '防火墙活跃会话数',
    expr: 'demo_conns',
    source: 'demo',
    isIndex: true,
    indexLabel: '并发连接',
  },
  {
    code: '601398',
    name: '磁盘读取吞吐',
    group: '存储网络',
    unit: 'MB/s',
    decimals: 2,
    title: '物理磁盘读取速率',
    expr: 'demo_disk_read',
    source: 'demo',
    ecoRole: 'disk',
  },
  {
    code: '601399',
    name: '磁盘写入吞吐',
    group: '存储网络',
    unit: 'MB/s',
    decimals: 2,
    title: '物理磁盘写入速率',
    expr: 'demo_disk_write',
    source: 'demo',
  },
  {
    code: '000304',
    name: 'CPU 封装温度',
    group: '系统',
    unit: '°C',
    decimals: 1,
    title: '处理器封装温度',
    expr: 'demo_cpu_temp',
    source: 'demo',
    alertHigh: 82,
  },
  {
    code: '688981',
    name: 'TSDB 写入速率',
    group: 'Prometheus',
    unit: '/s',
    decimals: 0,
    title: '时序库每秒样本写入数',
    expr: 'demo_tsdb_samples',
    source: 'demo',
  },
];

const BASE: Record<string, [number, number, number, number]> = {
  '000001': [28, 6.5, 3, 98],
  '000002': [54, 1.8, 10, 99],
  '600036': [145, 32, 0.5, 950],
  '600037': [36, 9, 0.2, 120],
  '600519': [1620, 110, 300, 2550],
  '600521': [34, 8, 0, 100],
  '300750': [26, 4.5, 4, 320],
  '000301': [4280, 260, 100, 30000],
  '601398': [42, 16, 0, 550],
  '601399': [24, 11, 0, 420],
  '000304': [51, 2.2, 32, 95],
  '688981': [1850, 140, 200, 8000],
};

export function createDemoSnapshot(nowMs = Date.now(), points = 120, stepMs = 5000): {
  series: Record<string, SeriesData>;
  targets: TargetInfo[];
} {
  const series: Record<string, SeriesData> = {};
  for (const m of DEMO_METRICS) {
    const [start, vol, lo, hi] = BASE[m.code] || [50, 5, 0, 100];
    const ms: number[] = [];
    const v: number[] = [];
    let cur = start;
    for (let i = points - 1; i >= 0; i--) {
      const t = nowMs - i * stepMs;
      const drift = (start - cur) * 0.08 + (Math.random() - 0.49) * vol;
      cur = Math.max(lo, Math.min(hi, cur + drift));
      ms.push(t);
      v.push(cur);
    }
    series[m.code] = { ms, v };
  }
  const targets: TargetInfo[] = [
    { job: 'demo-router', instance: '192.168.123.1:9273', up: true, scrapeDurationMs: 14.2 },
    { job: 'demo-node', instance: '192.168.123.10:9100', up: true, scrapeDurationMs: 8.6 },
    { job: 'demo-gpu', instance: '192.168.123.20:9400', up: true, scrapeDurationMs: 11.4 },
    { job: 'demo-blackbox', instance: '127.0.0.1:9115', up: true, scrapeDurationMs: 26.8 },
  ];
  return { series, targets };
}

export function stepDemoValues(current: Record<string, number>): Record<string, number> {
  const next: Record<string, number> = {};
  for (const m of DEMO_METRICS) {
    const [start, vol, lo, hi] = BASE[m.code] || [50, 5, 0, 100];
    const prev = current[m.code] ?? start;
    const spike = Math.random() < 0.04 ? (Math.random() - 0.45) * vol * 2.5 : 0;
    const drift = (start - prev) * 0.07 + (Math.random() - 0.49) * vol * 0.65 + spike;
    next[m.code] = Math.max(lo, Math.min(hi, prev + drift));
  }
  return next;
}
