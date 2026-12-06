import { describe, expect, it, vi } from 'vitest';

vi.mock('../grafana/api', () => ({
  queryBatch: vi.fn(async () => ({})),
}));

import { discoverMetricsFromSnapshot, injectLabelMatcher, pickWeirdCandidateNames } from '../grafana/discovery';

describe('universal metric discovery', () => {
  it('discovers OPNsense + CatWrt + Blackbox + Prometheus metrics accurately', () => {
    const names = [
      'cpu_usage_idle',
      'mem_used_percent',
      'net_bytes_recv',
      'net_bytes_sent',
      'catwrt_net_bytes_recv',
      'catwrt_net_bytes_sent',
      'pf_conns_total',
      'pf_state_inserts',
      'probe_duration_seconds',
      'probe_success',
      'ping_average_response_ms',
      'prometheus_tsdb_head_series',
      'up',
    ];
    const list = discoverMetricsFromSnapshot(
      names,
      [{ job: 'opnsense', instance: '192.168.123.1:9273', up: true }],
      {},
      {
        telegrafInterfaces: [{ iface: 'pppoe0', bps: 50_000_000 }],
        catwrtInterfaces: [{ iface: 'tun163', bps: 10_000_000 }],
        blackboxTargets: [
          { label: 'Cloudflare (走代理)', selectorKey: 'name', selectorVal: 'Cloudflare (走代理)', latencyMs: 42 },
        ],
      }
    );

    expect(list.some((m) => m.name.includes('路由器 CPU'))).toBe(true);
    expect(list.some((m) => m.name.includes('宽带(pppoe0) 下行'))).toBe(true);
    expect(list.some((m) => m.name.includes('网易专线(tun163) 下行'))).toBe(true);
    expect(list.some((m) => m.name.includes('Cloudflare (走代理) 延迟'))).toBe(true);
    expect(list.some((m) => m.name === 'PF 并发连接')).toBe(true);
    expect(list.filter((m) => m.isIndex).length).toBeLessThanOrEqual(8);
  });

  it('discovers Linux node_exporter and DCGM GPU metrics', () => {
    const names = [
      'node_cpu_seconds_total',
      'node_memory_MemTotal_bytes',
      'node_memory_MemAvailable_bytes',
      'node_disk_read_bytes_total',
      'node_network_receive_bytes_total',
      'DCGM_FI_DEV_GPU_UTIL',
      'DCGM_FI_DEV_GPU_TEMP',
    ];
    const list = discoverMetricsFromSnapshot(names, []);
    expect(list.some((m) => m.name === 'Node CPU 负载')).toBe(true);
    expect(list.some((m) => m.name === 'Node 内存占用')).toBe(true);
    expect(list.some((m) => m.name === 'GPU 算力负载')).toBe(true);
  });

  it('picks up weird custom exporter metrics while skipping internals/histograms', () => {
    const names = [
      'go_goroutines',
      'http_request_duration_seconds_bucket',
      'homeassistant_temperature_c',
      'ups_battery_charge',
      'my_custom_requests_total',
    ];
    const weird = pickWeirdCandidateNames(names);
    expect(weird).toEqual(['homeassistant_temperature_c', 'ups_battery_charge', 'my_custom_requests_total']);

    const list = discoverMetricsFromSnapshot(names, [], {}, {
      weirdSeries: [
        { name: 'homeassistant_temperature_c', isCounter: false, value: 24.5 },
        { name: 'my_custom_requests_total', isCounter: true, value: 12.3 },
      ],
    });
    expect(list.some((m) => m.group === '扩展指标' && m.expr.includes('homeassistant_temperature_c'))).toBe(true);
  });

  it('handles completely empty Prometheus gracefully', () => {
    const list = discoverMetricsFromSnapshot([], []);
    expect(list).toEqual([]);
  });

  it('merges label matchers without breaking existing PromQL selectors', () => {
    expect(injectLabelMatcher('100 - avg(cpu_usage_idle{cpu="cpu-total"})', 'job="opnsense"')).toBe(
      '100 - avg(cpu_usage_idle{cpu="cpu-total",job="opnsense"})'
    );
  });
});
