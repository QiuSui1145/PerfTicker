import { MetricDef, TargetInfo } from '../types';
import { ParsedSeriesPoint, queryBatch } from './api';

export interface ScopeFilter {
  job?: string;
  instance?: string;
}

export interface LabelProbeSnapshot {
  telegrafInterfaces: Array<{ iface: string; bps: number; job?: string }>;
  catwrtInterfaces: Array<{ iface: string; bps: number; job?: string }>;
  nodeInterfaces: Array<{ iface: string; bps: number; job?: string }>;
  blackboxTargets: Array<{ label: string; selectorKey: string; selectorVal: string; latencyMs: number }>;
  pingTargets: Array<{ url: string; latencyMs: number }>;
  weirdSeries: Array<{ name: string; isCounter: boolean; value: number }>;
}

const INTERNAL_EXACT = new Set(['up']);

const INTERNAL_PREFIXES = [
  'go_',
  'promhttp_',
  'process_',
  'scrape_',
  'prometheus_',
  'alertmanager_',
];

const KNOWN_PREFIXES = [
  'node_',
  'cpu_',
  'mem_',
  'net_',
  'disk_',
  'diskio_',
  'pf_',
  'ping_',
  'system_',
  'processes_',
  'catwrt_',
  'probe_',
  'windows_',
  'dcgm_',
  'nvidia_',
  'amdgpu_',
  'container_',
  'kube_',
  'apt_',
];

export function injectLabelMatcher(expr: string, matcher: string): string {
  if (!matcher) {
    return expr;
  }
  // If metric already has braces, append matcher inside the first brace pair
  return expr.replace(/([a-zA-Z_:][a-zA-Z0-9_:]*)(\{([^}]*)\})?/g, (full, metric, hasBraces, inner, offset, str) => {
    // Avoid touching PromQL keywords or functions followed by '('
    const after = str.slice(offset + full.length).trimStart();
    if (after.startsWith('(') || ['by', 'without', 'on', 'ignoring', 'group_left', 'group_right', 'bool', 'offset'].includes(metric)) {
      return full;
    }
    if (hasBraces) {
      const trimmed = (inner || '').trim();
      if (!trimmed) {
        return `${metric}{${matcher}}`;
      }
      return `${metric}{${trimmed},${matcher}}`;
    }
    return `${metric}{${matcher}}`;
  });
}

export function buildMatcher(scope: ScopeFilter): string {
  const parts: string[] = [];
  if (scope.job) {
    parts.push(`job="${scope.job.replace(/"/g, '\\"')}"`);
  }
  if (scope.instance) {
    parts.push(`instance="${scope.instance.replace(/"/g, '\\"')}"`);
  }
  return parts.join(',');
}

function addSelector(metric: string, extraMatcher: string, scopeMatcher: string): string {
  const parts = [extraMatcher, scopeMatcher].filter(Boolean);
  return parts.length ? `${metric}{${parts.join(',')}}` : metric;
}

export function discoverMetricsFromSnapshot(
  metricNames: string[],
  targets: TargetInfo[],
  scope: ScopeFilter = {},
  probes?: Partial<LabelProbeSnapshot>
): MetricDef[] {
  const set = new Set(metricNames);
  const matcher = buildMatcher(scope);
  const candidates: MetricDef[] = [];
  const usedCodes = new Set<string>();

  const nextCode = (preferred: string, fallbackPrefix: string): string => {
    if (!usedCodes.has(preferred)) {
      usedCodes.add(preferred);
      return preferred;
    }
    let n = 1;
    while (n < 999) {
      const code = `${fallbackPrefix}${String(n).padStart(3, '0')}`;
      if (!usedCodes.has(code)) {
        usedCodes.add(code);
        return code;
      }
      n++;
    }
    return `${fallbackPrefix}${Math.floor(Math.random() * 900 + 100)}`;
  };

  const push = (def: Omit<MetricDef, 'source'>) => {
    const code = nextCode(def.code, '900');
    candidates.push({ ...def, code, source: 'auto' });
  };

  // ── 1. Node Exporter (Linux) ─────────────────────────────────────────────
  if (set.has('node_cpu_seconds_total')) {
    push({
      code: '000002',
      name: 'Node CPU 负载',
      group: '处理器',
      unit: '%',
      decimals: 1,
      title: 'Linux 主机 CPU 利用率',
      expr: `100 - (avg(rate(${addSelector('node_cpu_seconds_total', 'mode="idle"', matcher)}[1m])) * 100)`,
      ecoRole: 'cpu',
      alertHigh: 88,
    });
  }
  if (set.has('node_cpu_scaling_frequency_hertz')) {
    push({
      code: '000001',
      name: 'Node CPU 主频',
      group: '处理器',
      unit: 'GHz',
      decimals: 2,
      title: 'Linux 处理器平均频率',
      expr: `avg(${addSelector('node_cpu_scaling_frequency_hertz', '', matcher)})`,
      scale: 1e-9,
    });
  }
  if (set.has('node_load1')) {
    push({
      code: '000010',
      name: 'Node 1m 负载',
      group: '处理器',
      unit: '',
      decimals: 2,
      title: '系统 1 分钟平均负载',
      expr: `avg(${addSelector('node_load1', '', matcher)})`,
    });
  }
  if (set.has('node_memory_MemTotal_bytes') && set.has('node_memory_MemAvailable_bytes')) {
    push({
      code: '000003',
      name: 'Node 内存占用',
      group: '内存',
      unit: '%',
      decimals: 1,
      title: '物理内存使用率',
      expr: `(1 - sum(${addSelector('node_memory_MemAvailable_bytes', '', matcher)}) / clamp_min(sum(${addSelector('node_memory_MemTotal_bytes', '', matcher)}), 1)) * 100`,
      ecoRole: 'mem',
      alertHigh: 90,
    });
    push({
      code: '000858',
      name: 'Node 已用内存',
      group: '内存',
      unit: 'GB',
      decimals: 2,
      title: '物理内存已用容量',
      expr: `sum(${addSelector('node_memory_MemTotal_bytes', '', matcher)}) - sum(${addSelector('node_memory_MemAvailable_bytes', '', matcher)})`,
      scale: 1 / 1073741824,
    });
  }
  if (set.has('node_disk_read_bytes_total')) {
    push({
      code: '601398',
      name: 'Node 磁盘读取',
      group: '存储网络',
      unit: 'MB/s',
      decimals: 2,
      title: '磁盘读取吞吐率',
      expr: `sum(rate(${addSelector('node_disk_read_bytes_total', '', matcher)}[1m]))`,
      scale: 1 / 1048576,
      ecoRole: 'disk',
    });
  }
  if (set.has('node_disk_written_bytes_total')) {
    push({
      code: '601399',
      name: 'Node 磁盘写入',
      group: '存储网络',
      unit: 'MB/s',
      decimals: 2,
      title: '磁盘写入吞吐率',
      expr: `sum(rate(${addSelector('node_disk_written_bytes_total', '', matcher)}[1m]))`,
      scale: 1 / 1048576,
    });
  }
  if (set.has('node_network_receive_bytes_total')) {
    const nodeIfaces = probes?.nodeInterfaces?.slice(0, 3) || [];
    if (nodeIfaces.length > 0) {
      nodeIfaces.forEach((it, idx) => {
        push({
          code: `6001${String(idx + 1).padStart(2, '0')}`,
          name: `网卡 ${it.iface} 下行`,
          group: '存储网络',
          unit: 'Mbps',
          decimals: 2,
          title: `Node 网卡 ${it.iface} 接收速率`,
          expr: `sum(rate(${addSelector('node_network_receive_bytes_total', `device="${it.iface}"`, matcher)}[1m])) * 8`,
          scale: 1e-6,
          ecoRole: idx === 0 ? 'net' : undefined,
        });
      });
    } else {
      push({
        code: '600036',
        name: 'Node 网络下行',
        group: '存储网络',
        unit: 'Mbps',
        decimals: 2,
        title: '非回环网卡总接收速率',
        expr: `sum(rate(${addSelector('node_network_receive_bytes_total', 'device!~"lo|veth.*|docker.*|br-.*"', matcher)}[1m])) * 8`,
        scale: 1e-6,
        ecoRole: 'net',
      });
    }
  }
  if (set.has('node_network_transmit_bytes_total')) {
    push({
      code: '600037',
      name: 'Node 网络上行',
      group: '存储网络',
      unit: 'Mbps',
      decimals: 2,
      title: '非回环网卡总发送速率',
      expr: `sum(rate(${addSelector('node_network_transmit_bytes_total', 'device!~"lo|veth.*|docker.*|br-.*"', matcher)}[1m])) * 8`,
      scale: 1e-6,
    });
  }
  if (set.has('node_hwmon_temp_celsius')) {
    push({
      code: '000304',
      name: '硬件传感器温度',
      group: '系统',
      unit: '°C',
      decimals: 1,
      title: 'hwmon 最高温度',
      expr: `max(${addSelector('node_hwmon_temp_celsius', '', matcher)})`,
      alertHigh: 82,
    });
  }
  if (set.has('node_context_switches_total')) {
    push({
      code: '000300',
      name: '上下文切换',
      group: '系统',
      unit: 'K/s',
      decimals: 1,
      title: '每秒上下文切换',
      expr: `sum(rate(${addSelector('node_context_switches_total', '', matcher)}[1m]))`,
      scale: 1e-3,
    });
  }

  // ── 2. Telegraf / OPNsense / BSD ─────────────────────────────────────────
  if (set.has('cpu_usage_idle')) {
    push({
      code: '000001',
      name: '路由器 CPU 负载',
      group: '网络路由',
      unit: '%',
      decimals: 1,
      title: 'Telegraf/OPNsense 整机 CPU 利用率',
      expr: `avg(100 - ${addSelector('cpu_usage_idle', 'cpu="cpu-total"', matcher)})`,
      ecoRole: 'cpu',
      alertHigh: 85,
    });
  }
  if (set.has('cpu_usage_user')) {
    push({
      code: '000011',
      name: 'CPU 用户态',
      group: '网络路由',
      unit: '%',
      decimals: 1,
      title: 'CPU User 占比',
      expr: `avg(${addSelector('cpu_usage_user', 'cpu="cpu-total"', matcher)})`,
    });
  }
  if (set.has('cpu_usage_system')) {
    push({
      code: '000012',
      name: 'CPU 内核态',
      group: '网络路由',
      unit: '%',
      decimals: 1,
      title: 'CPU System 占比',
      expr: `avg(${addSelector('cpu_usage_system', 'cpu="cpu-total"', matcher)})`,
    });
  }
  if (set.has('mem_used_percent')) {
    push({
      code: '000003',
      name: '路由器内存占用',
      group: '网络路由',
      unit: '%',
      decimals: 1,
      title: 'Telegraf/OPNsense 内存使用率',
      expr: `avg(${addSelector('mem_used_percent', '', matcher)})`,
      ecoRole: 'mem',
      alertHigh: 90,
    });
  }
  if (set.has('system_load1')) {
    push({
      code: '000015',
      name: '路由 Load1',
      group: '网络路由',
      unit: '',
      decimals: 2,
      title: '路由器 1 分钟系统负载',
      expr: `avg(${addSelector('system_load1', '', matcher)})`,
    });
  }

  // Active Telegraf interfaces
  if (set.has('net_bytes_recv')) {
    const ifaces = probes?.telegrafInterfaces?.slice(0, 4) || [];
    if (ifaces.length > 0) {
      ifaces.forEach((it, idx) => {
        const label = it.iface === 'pppoe0' ? '宽带(pppoe0)' : it.iface === 'vtnet0' ? '内网(vtnet0)' : it.iface;
        push({
          code: `6002${String(idx * 2 + 1).padStart(2, '0')}`,
          name: `${label} 下行`,
          group: '网络路由',
          unit: 'Mbps',
          decimals: 2,
          title: `接口 ${it.iface} 接收带宽`,
          expr: `sum(rate(${addSelector('net_bytes_recv', `interface="${it.iface}"`, matcher)}[1m])) * 8`,
          scale: 1e-6,
          ecoRole: idx === 0 ? 'net' : undefined,
        });
        if (set.has('net_bytes_sent')) {
          push({
            code: `6002${String(idx * 2 + 2).padStart(2, '0')}`,
            name: `${label} 上行`,
            group: '网络路由',
            unit: 'Mbps',
            decimals: 2,
            title: `接口 ${it.iface} 发送带宽`,
            expr: `sum(rate(${addSelector('net_bytes_sent', `interface="${it.iface}"`, matcher)}[1m])) * 8`,
            scale: 1e-6,
          });
        }
      });
    } else {
      push({
        code: '600201',
        name: '路由总下行',
        group: '网络路由',
        unit: 'Mbps',
        decimals: 2,
        title: 'Telegraf 接口接收总带宽',
        expr: `sum(rate(${addSelector('net_bytes_recv', 'interface!~"lo.*"', matcher)}[1m])) * 8`,
        scale: 1e-6,
        ecoRole: 'net',
      });
      if (set.has('net_bytes_sent')) {
        push({
          code: '600202',
          name: '路由总上行',
          group: '网络路由',
          unit: 'Mbps',
          decimals: 2,
          title: 'Telegraf 接口发送总带宽',
          expr: `sum(rate(${addSelector('net_bytes_sent', 'interface!~"lo.*"', matcher)}[1m])) * 8`,
          scale: 1e-6,
        });
      }
    }
  }

  // CatWrt interfaces
  if (set.has('catwrt_net_bytes_recv')) {
    const cwIfaces = probes?.catwrtInterfaces?.slice(0, 3) || [];
    if (cwIfaces.length > 0) {
      cwIfaces.forEach((it, idx) => {
        const label = it.iface === 'tun163' ? '网易专线(tun163)' : `旁路由(${it.iface})`;
        push({
          code: `6003${String(idx * 2 + 1).padStart(2, '0')}`,
          name: `${label} 下行`,
          group: '网络路由',
          unit: 'Mbps',
          decimals: 2,
          title: `CatWrt 接口 ${it.iface} 下行速率`,
          expr: `sum(rate(${addSelector('catwrt_net_bytes_recv', `interface="${it.iface}"`, matcher)}[1m])) * 8`,
          scale: 1e-6,
        });
        if (set.has('catwrt_net_bytes_sent')) {
          push({
            code: `6003${String(idx * 2 + 2).padStart(2, '0')}`,
            name: `${label} 上行`,
            group: '网络路由',
            unit: 'Mbps',
            decimals: 2,
            title: `CatWrt 接口 ${it.iface} 上行速率`,
            expr: `sum(rate(${addSelector('catwrt_net_bytes_sent', `interface="${it.iface}"`, matcher)}[1m])) * 8`,
            scale: 1e-6,
          });
        }
      });
    } else {
      push({
        code: '600301',
        name: 'CatWrt 下行',
        group: '网络路由',
        unit: 'Mbps',
        decimals: 2,
        title: 'CatWrt 接收总带宽',
        expr: `sum(rate(${addSelector('catwrt_net_bytes_recv', '', matcher)}[1m])) * 8`,
        scale: 1e-6,
      });
    }
  }

  // OPNsense PF Firewall
  if (set.has('pf_conns_total')) {
    push({
      code: '000301',
      name: 'PF 并发连接',
      group: '网络路由',
      unit: '',
      decimals: 0,
      title: 'OPNsense PF 防火墙总连接数',
      expr: `sum(${addSelector('pf_conns_total', '', matcher)})`,
    });
  }
  if (set.has('pf_conns_tcp_established')) {
    push({
      code: '000302',
      name: 'TCP 已建立连接',
      group: '网络路由',
      unit: '',
      decimals: 0,
      title: 'PF TCP Established 会话数',
      expr: `sum(${addSelector('pf_conns_tcp_established', '', matcher)})`,
    });
  }
  if (set.has('pf_state_inserts')) {
    push({
      code: '000303',
      name: 'PF 新建连接速率',
      group: '网络路由',
      unit: '/s',
      decimals: 1,
      title: 'PF 状态表每秒新增会话',
      expr: `sum(rate(${addSelector('pf_state_inserts', '', matcher)}[1m]))`,
    });
  }

  // Telegraf DiskIO
  if (set.has('diskio_read_bytes')) {
    push({
      code: '601398',
      name: '路由磁盘读取',
      group: '存储网络',
      unit: 'MB/s',
      decimals: 2,
      title: 'Telegraf 物理磁盘读取吞吐',
      expr: `sum(rate(${addSelector('diskio_read_bytes', '', matcher)}[1m]))`,
      scale: 1 / 1048576,
      ecoRole: 'disk',
    });
  }
  if (set.has('diskio_write_bytes')) {
    push({
      code: '601399',
      name: '路由磁盘写入',
      group: '存储网络',
      unit: 'MB/s',
      decimals: 2,
      title: 'Telegraf 物理磁盘写入吞吐',
      expr: `sum(rate(${addSelector('diskio_write_bytes', '', matcher)}[1m]))`,
      scale: 1 / 1048576,
    });
  }

  // ── 3. Blackbox & Ping 链路探测 ──────────────────────────────────────────
  if (set.has('probe_duration_seconds')) {
    const bb = probes?.blackboxTargets?.slice(0, 4) || [];
    if (bb.length > 0) {
      bb.forEach((b, idx) => {
        push({
          code: `3007${String(50 + idx)}`,
          name: `${b.label} 延迟`,
          group: '链路探测',
          unit: 'ms',
          decimals: 1,
          title: `Blackbox 探测耗时 (${b.label})`,
          expr: `avg(${addSelector('probe_duration_seconds', `${b.selectorKey}="${b.selectorVal}"`, matcher)})`,
          scale: 1000,
          alertHigh: 500,
        });
      });
    } else {
      push({
        code: '300750',
        name: 'Blackbox 平均延迟',
        group: '链路探测',
        unit: 'ms',
        decimals: 1,
        title: 'HTTP/ICMP 探测平均耗时',
        expr: `avg(${addSelector('probe_duration_seconds', '', matcher)})`,
        scale: 1000,
        alertHigh: 500,
      });
    }
  }
  if (set.has('probe_success')) {
    push({
      code: '300760',
      name: '代理探测可用率',
      group: '链路探测',
      unit: '%',
      decimals: 1,
      title: 'Blackbox 探针成功比例',
      expr: `avg(${addSelector('probe_success', '', matcher)}) * 100`,
      alertLow: 50,
    });
  }
  if (set.has('ping_average_response_ms')) {
    const pings = probes?.pingTargets?.slice(0, 3) || [];
    if (pings.length > 0) {
      pings.forEach((p, idx) => {
        push({
          code: `3007${String(70 + idx)}`,
          name: `Ping ${p.url}`,
          group: '链路探测',
          unit: 'ms',
          decimals: 1,
          title: `Telegraf Ping 平均延迟 (${p.url})`,
          expr: `avg(${addSelector('ping_average_response_ms', `url="${p.url}"`, matcher)})`,
          alertHigh: 200,
        });
      });
    } else {
      push({
        code: '300770',
        name: 'Ping 平均延迟',
        group: '链路探测',
        unit: 'ms',
        decimals: 1,
        title: 'Telegraf Ping 平均往返时延',
        expr: `avg(${addSelector('ping_average_response_ms', '', matcher)})`,
        alertHigh: 200,
      });
    }
  }
  if (set.has('ping_percent_packet_loss')) {
    push({
      code: '300780',
      name: 'Ping 丢包率',
      group: '链路探测',
      unit: '%',
      decimals: 1,
      title: 'Telegraf Ping 丢包比例',
      expr: `max(${addSelector('ping_percent_packet_loss', '', matcher)})`,
      alertHigh: 5,
    });
  }

  // ── 4. Windows Exporter ──────────────────────────────────────────────────
  if (set.has('windows_cpu_time_total')) {
    push({
      code: '000021',
      name: 'Windows CPU 负载',
      group: '处理器',
      unit: '%',
      decimals: 1,
      title: 'Windows 主机 CPU 利用率',
      expr: `100 - (avg(rate(${addSelector('windows_cpu_time_total', 'mode="idle"', matcher)}[1m])) * 100)`,
      ecoRole: 'cpu',
      alertHigh: 88,
    });
  }
  if (set.has('windows_os_physical_memory_free_bytes') && set.has('windows_cs_physical_memory_bytes')) {
    push({
      code: '000022',
      name: 'Windows 内存占用',
      group: '内存',
      unit: '%',
      decimals: 1,
      title: 'Windows 物理内存使用率',
      expr: `(1 - sum(${addSelector('windows_os_physical_memory_free_bytes', '', matcher)}) / clamp_min(sum(${addSelector('windows_cs_physical_memory_bytes', '', matcher)}), 1)) * 100`,
      ecoRole: 'mem',
    });
  }

  // ── 5. GPU (NVIDIA DCGM / nvidia_smi / amdgpu) ───────────────────────────
  if (set.has('DCGM_FI_DEV_GPU_UTIL') || set.has('nvidia_smi_utilization_gpu_ratio')) {
    const expr = set.has('DCGM_FI_DEV_GPU_UTIL')
      ? `avg(${addSelector('DCGM_FI_DEV_GPU_UTIL', '', matcher)})`
      : `avg(${addSelector('nvidia_smi_utilization_gpu_ratio', '', matcher)}) * 100`;
    push({
      code: '600521',
      name: 'GPU 算力负载',
      group: '图形',
      unit: '%',
      decimals: 1,
      title: 'GPU 核心计算利用率',
      expr,
      ecoRole: 'gpu',
      alertHigh: 95,
    });
  }
  if (set.has('DCGM_FI_DEV_SM_CLOCK') || set.has('nvidia_smi_clocks_current_graphics_clock_hz')) {
    const isDc = set.has('DCGM_FI_DEV_SM_CLOCK');
    push({
      code: '600519',
      name: 'GPU 核心频率',
      group: '图形',
      unit: 'MHz',
      decimals: 0,
      title: 'GPU SM 实时频率',
      expr: isDc
        ? `avg(${addSelector('DCGM_FI_DEV_SM_CLOCK', '', matcher)})`
        : `avg(${addSelector('nvidia_smi_clocks_current_graphics_clock_hz', '', matcher)}) / 1e6`,
    });
  }
  if (set.has('DCGM_FI_DEV_GPU_TEMP') || set.has('nvidia_smi_temperature_gpu')) {
    const isDc = set.has('DCGM_FI_DEV_GPU_TEMP');
    push({
      code: '600523',
      name: 'GPU 核心温度',
      group: '图形',
      unit: '°C',
      decimals: 0,
      title: 'GPU 芯片温度',
      expr: `max(${addSelector(isDc ? 'DCGM_FI_DEV_GPU_TEMP' : 'nvidia_smi_temperature_gpu', '', matcher)})`,
      alertHigh: 84,
    });
  }

  // ── 6. Containers / Kubernetes ───────────────────────────────────────────
  if (set.has('container_cpu_usage_seconds_total')) {
    push({
      code: '688101',
      name: '容器 CPU 总核数',
      group: '容器',
      unit: '核',
      decimals: 2,
      title: '所有容器消耗 CPU 核心数',
      expr: `sum(rate(${addSelector('container_cpu_usage_seconds_total', 'container!=""', matcher)}[1m]))`,
    });
  }
  if (set.has('container_memory_working_set_bytes')) {
    push({
      code: '688102',
      name: '容器工作集内存',
      group: '容器',
      unit: 'GB',
      decimals: 2,
      title: '容器总 Working Set 内存',
      expr: `sum(${addSelector('container_memory_working_set_bytes', 'container!=""', matcher)})`,
      scale: 1 / 1073741824,
    });
  }

  // ── 7. 奇奇怪怪 / 自定义非标 Exporter 自动发现 ───────────────────────────
  if (probes?.weirdSeries && probes.weirdSeries.length > 0) {
    probes.weirdSeries.slice(0, 8).forEach((w, idx) => {
      push({
        code: `6888${String(idx + 1).padStart(2, '0')}`,
        name: w.name.length > 22 ? `${w.name.slice(0, 20)}…` : w.name,
        group: '扩展指标',
        unit: w.isCounter ? '/s' : '',
        decimals: w.isCounter ? 2 : 1,
        title: `自动发现指标: ${w.name}`,
        expr: w.isCounter
          ? `sum(rate(${addSelector(w.name, '', matcher)}[1m]))`
          : `avg(${addSelector(w.name, '', matcher)})`,
      });
    });
  }

  // ── 8. Prometheus 引擎与采集健康（兜底盘面，永远可用）────────────────────
  if (set.has('up') || targets.length > 0) {
    push({
      code: '000900',
      name: '在线采集目标',
      group: 'Prometheus',
      unit: '',
      decimals: 0,
      title: '处于 UP 状态的 Exporter 数量',
      expr: `sum(${addSelector('up', '', matcher)})`,
    });
    push({
      code: '000901',
      name: '目标健康率',
      group: 'Prometheus',
      unit: '%',
      decimals: 1,
      title: '所有采集目标 UP 比例',
      expr: `avg(${addSelector('up', '', matcher)}) * 100`,
      alertLow: 90,
    });
  }
  if (set.has('scrape_duration_seconds')) {
    push({
      code: '000902',
      name: '平均抓取耗时',
      group: 'Prometheus',
      unit: 'ms',
      decimals: 1,
      title: 'Exporter Scrape 平均耗时',
      expr: `avg(${addSelector('scrape_duration_seconds', '', matcher)})`,
      scale: 1000,
    });
  }
  if (set.has('prometheus_tsdb_head_series')) {
    push({
      code: '688981',
      name: 'TSDB 活跃序列',
      group: 'Prometheus',
      unit: '',
      decimals: 0,
      title: 'Prometheus 内存 Head 活跃时间序列数',
      expr: 'sum(prometheus_tsdb_head_series)',
    });
  }
  if (set.has('prometheus_tsdb_head_samples_appended_total')) {
    push({
      code: '688982',
      name: 'TSDB 写入速率',
      group: 'Prometheus',
      unit: '/s',
      decimals: 0,
      title: '每秒写入样本数',
      expr: 'sum(rate(prometheus_tsdb_head_samples_appended_total[1m]))',
    });
  }
  if (set.has('go_memstats_alloc_bytes')) {
    push({
      code: '688983',
      name: 'Prom 堆内存',
      group: 'Prometheus',
      unit: 'MB',
      decimals: 1,
      title: 'Go 运行时 Heap Alloc 内存',
      expr: `avg(${addSelector('go_memstats_alloc_bytes', '', matcher)})`,
      scale: 1 / 1048576,
    });
  }

  return assignTopIndices(candidates);
}

export function assignTopIndices(metrics: MetricDef[]): MetricDef[] {
  const result = metrics.map((m) => ({ ...m, isIndex: false }));
  const priorityGroups = ['网络路由', '处理器', '图形', '内存', '链路探测', '存储网络', '容器', '扩展指标', 'Prometheus'];

  // Pick up to 8 diverse indices: at least first 2 from each present group, then fill remaining slots
  const chosen = new Set<string>();
  for (const grp of priorityGroups) {
    const items = result.filter((m) => m.group === grp);
    for (const item of items.slice(0, 2)) {
      if (chosen.size < 8) {
        chosen.add(item.code);
        item.isIndex = true;
      }
    }
  }
  for (const item of result) {
    if (chosen.size >= 8) {
      break;
    }
    if (!chosen.has(item.code)) {
      chosen.add(item.code);
      item.isIndex = true;
    }
  }
  return result;
}

export function pickWeirdCandidateNames(metricNames: string[]): string[] {
  const candidates: string[] = [];
  for (const name of metricNames) {
    if (INTERNAL_EXACT.has(name) || INTERNAL_PREFIXES.some((p) => name.startsWith(p))) {
      continue;
    }
    if (KNOWN_PREFIXES.some((p) => name.startsWith(p))) {
      continue;
    }
    // Skip histogram buckets/sum/count duplicates
    if (name.endsWith('_bucket') || name.endsWith('_sum') || name.endsWith('_created') || name.endsWith('_info')) {
      continue;
    }
    candidates.push(name);
    if (candidates.length >= 16) {
      break;
    }
  }
  return candidates;
}

function isCounterName(name: string): boolean {
  return (
    name.endsWith('_total') ||
    name.endsWith('_bytes') ||
    name.endsWith('_packets') ||
    name.endsWith('_count') ||
    name.endsWith('_seconds')
  );
}

function lastPointValue(s: ParsedSeriesPoint): number {
  return s.v[s.v.length - 1] ?? 0;
}

export async function discoverLiveMarket(
  dsUid: string,
  dsType: string,
  metricNames: string[],
  targets: TargetInfo[],
  scope: ScopeFilter = {}
): Promise<{ metrics: MetricDef[]; probes: LabelProbeSnapshot }> {
  const set = new Set(metricNames);
  const matcher = buildMatcher(scope);
  const probes: LabelProbeSnapshot = {
    telegrafInterfaces: [],
    catwrtInterfaces: [],
    nodeInterfaces: [],
    blackboxTargets: [],
    pingTargets: [],
    weirdSeries: [],
  };

  // Phase 1: Batch-probe active labels for interfaces / blackbox / ping / weird metrics
  const probeQueries: Array<{ refId: string; expr: string }> = [];
  if (set.has('net_bytes_recv')) {
    probeQueries.push({
      refId: 'tg_if',
      expr: `topk(6, sum by (interface) (rate(${addSelector('net_bytes_recv', 'interface!~"lo.*"', matcher)}[1m])) * 8)`,
    });
  }
  if (set.has('catwrt_net_bytes_recv')) {
    probeQueries.push({
      refId: 'cw_if',
      expr: `topk(4, sum by (interface) (rate(${addSelector('catwrt_net_bytes_recv', '', matcher)}[1m])) * 8)`,
    });
  }
  if (set.has('node_network_receive_bytes_total')) {
    probeQueries.push({
      refId: 'nd_if',
      expr: `topk(4, sum by (device) (rate(${addSelector('node_network_receive_bytes_total', 'device!~"lo|veth.*|docker.*|br-.*"', matcher)}[1m])) * 8)`,
    });
  }
  if (set.has('probe_duration_seconds')) {
    probeQueries.push({
      refId: 'bb',
      expr: `avg by (name, target, instance) (${addSelector('probe_duration_seconds', '', matcher)})`,
    });
  }
  if (set.has('ping_average_response_ms')) {
    probeQueries.push({
      refId: 'ping',
      expr: `avg by (url) (${addSelector('ping_average_response_ms', '', matcher)})`,
    });
  }

  const weirdNames = pickWeirdCandidateNames(metricNames);
  weirdNames.forEach((wn, i) => {
    probeQueries.push({
      refId: `w_${i}`,
      expr: isCounterName(wn)
        ? `sum(rate(${addSelector(wn, '', matcher)}[1m]))`
        : `avg(${addSelector(wn, '', matcher)})`,
    });
  });

  if (probeQueries.length > 0) {
    const res = await queryBatch(dsUid, dsType, probeQueries, 'instant');
    for (const s of res.tg_if || []) {
      const iface = s.labels.interface;
      if (iface) {
        probes.telegrafInterfaces.push({ iface, bps: lastPointValue(s) });
      }
    }
    probes.telegrafInterfaces.sort((a, b) => b.bps - a.bps);

    for (const s of res.cw_if || []) {
      const iface = s.labels.interface;
      if (iface) {
        probes.catwrtInterfaces.push({ iface, bps: lastPointValue(s) });
      }
    }
    probes.catwrtInterfaces.sort((a, b) => b.bps - a.bps);

    for (const s of res.nd_if || []) {
      const iface = s.labels.device;
      if (iface) {
        probes.nodeInterfaces.push({ iface, bps: lastPointValue(s) });
      }
    }
    probes.nodeInterfaces.sort((a, b) => b.bps - a.bps);

    for (const s of res.bb || []) {
      const selectorKey = s.labels.name ? 'name' : s.labels.target ? 'target' : 'instance';
      const selectorVal = s.labels[selectorKey];
      if (selectorVal) {
        probes.blackboxTargets.push({
          label: s.labels.name || s.labels.target || selectorVal,
          selectorKey,
          selectorVal,
          latencyMs: lastPointValue(s) * 1000,
        });
      }
    }

    for (const s of res.ping || []) {
      const url = s.labels.url;
      if (url) {
        probes.pingTargets.push({ url, latencyMs: lastPointValue(s) });
      }
    }

    weirdNames.forEach((wn, i) => {
      const pts = res[`w_${i}`];
      if (pts && pts.length > 0) {
        const val = lastPointValue(pts[0]);
        if (Number.isFinite(val)) {
          probes.weirdSeries.push({ name: wn, isCounter: isCounterName(wn), value: val });
        }
      }
    });
  }

  // Phase 2: Build candidate list & prune stale/historical series (e.g. inactive node_exporter)
  const candidates = discoverMetricsFromSnapshot(metricNames, targets, scope, probes);
  if (!candidates.length) {
    return { metrics: [], probes };
  }

  const checkRes = await queryBatch(
    dsUid,
    dsType,
    candidates.map((c) => ({ refId: c.code, expr: c.expr })),
    'instant'
  );
  const live = candidates.filter((c) => (checkRes[c.code]?.length || 0) > 0);
  const finalList = live.length > 0 ? assignTopIndices(live) : assignTopIndices(candidates.slice(0, 8));

  return { metrics: finalList, probes };
}
