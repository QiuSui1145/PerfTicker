import { describe, expect, it } from 'vitest';
import { extractMetricsFromDashboard, resolveTemplateVars } from '../grafana/dashboardSync';

describe('dashboardSync', () => {
  it('resolves Grafana builtin & custom template variables', () => {
    const out = resolveTemplateVars(
      'rate(net_bytes_recv{job="$job",interface=~"${iface}"}[$__rate_interval]) * 8',
      [
        { name: 'job', current: { value: 'opnsense' } },
        { name: 'iface', current: { value: 'pppoe0' } },
      ]
    );
    expect(out).toBe('rate(net_bytes_recv{job="opnsense",interface=~"pppoe0"}[1m]) * 8');
  });

  it('extracts panels recursively including collapsed rows and skips hidden targets', () => {
    const dashboard = {
      title: 'OPNsense 路由器实时监控',
      templating: { list: [] },
      panels: [
        {
          id: 1,
          title: 'CPU 使用率',
          type: 'stat',
          fieldConfig: { defaults: { unit: 'percent', decimals: 1 } },
          targets: [{ expr: '100 - cpu_usage_idle{job="opnsense",cpu="cpu-total"}' }],
        },
        {
          id: 2,
          title: '联通宽带实时流量 (pppoe0)',
          type: 'timeseries',
          fieldConfig: { defaults: { unit: 'bps' } },
          targets: [
            { expr: 'rate(net_bytes_recv{job="opnsense",interface="pppoe0"}[1m]) * 8', legendFormat: '下行' },
            { expr: 'rate(net_bytes_sent{job="opnsense",interface="pppoe0"}[1m]) * 8', legendFormat: '上行' },
            { expr: 'hidden_metric', hide: true },
          ],
        },
        {
          id: 99,
          type: 'row',
          title: '折叠行',
          panels: [
            {
              id: 3,
              title: 'PF 并发连接',
              type: 'timeseries',
              fieldConfig: { defaults: { unit: 'short' } },
              targets: [{ expr: 'pf_conns_total{job="opnsense"}' }],
            },
          ],
        },
      ],
    };

    const items = extractMetricsFromDashboard(dashboard);
    expect(items).toHaveLength(4);
    expect(items[0]).toMatchObject({ code: '800001', unit: '%', decimals: 1 });
    expect(items[1]).toMatchObject({ code: '800002', unit: 'Mbps', scale: 1e-6 });
    expect(items[2]).toMatchObject({ code: '800003', unit: 'Mbps', scale: 1e-6 });
    expect(items[3]).toMatchObject({ code: '800004', name: 'PF 并发连接', unit: '' });
  });
});
