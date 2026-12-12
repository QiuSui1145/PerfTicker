import React, { useMemo, useState } from 'react';
import { CustomMetricConfig, DashboardSummary, MetricDef } from '../types';

export interface MetricPickerModalProps {
  open: boolean;
  onClose: () => void;
  dashboards: DashboardSummary[];
  importedDashboardUids: string[];
  onToggleDashboard: (dash: DashboardSummary) => Promise<void>;
  metricNames: string[];
  existingExprs: Set<string>;
  customMetrics: CustomMetricConfig[];
  onAddCustomMetric: (m: CustomMetricConfig) => void;
  onRemoveCustomMetric: (code: string) => void;
  onJumpToCode: (code: string) => void;
  activeMetrics: MetricDef[];
}

type TabKey = 'dashboards' | 'metrics' | 'custom';

export const MetricPickerModal: React.FC<MetricPickerModalProps> = ({
  open,
  onClose,
  dashboards,
  importedDashboardUids,
  onToggleDashboard,
  metricNames,
  existingExprs,
  customMetrics,
  onAddCustomMetric,
  onRemoveCustomMetric,
}) => {
  const [tab, setTab] = useState<TabKey>('dashboards');
  const [filter, setFilter] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [code, setCode] = useState('880001');
  const [name, setName] = useState('');
  const [group, setGroup] = useState('自选定制');
  const [expr, setExpr] = useState('');
  const [unit, setUnit] = useState('');
  const [decimals, setDecimals] = useState('2');
  const [scale, setScale] = useState('1');

  const filteredMetrics = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q ? metricNames.filter((m) => m.toLowerCase().includes(q)) : metricNames;
    return list.slice(0, 120);
  }, [metricNames, filter]);

  if (!open) {
    return null;
  }

  const handleQuickAddMetric = (metricName: string) => {
    const isCounter =
      metricName.endsWith('_total') ||
      metricName.endsWith('_bytes') ||
      metricName.endsWith('_seconds') ||
      metricName.endsWith('_count');
    const generatedExpr = isCounter ? `sum(rate(${metricName}[1m]))` : `avg(${metricName})`;
    const randCode = `88${String(Math.floor(1000 + Math.random() * 8999))}`;
    onAddCustomMetric({
      code: randCode,
      name: metricName.length > 22 ? `${metricName.slice(0, 20)}…` : metricName,
      group: '扩展指标',
      expr: generatedExpr,
      unit: isCounter ? '/s' : '',
      decimals: 2,
      scale: 1,
    });
  };

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !expr.trim()) {
      return;
    }
    onAddCustomMetric({
      code: code.trim() || `88${Math.floor(1000 + Math.random() * 8999)}`,
      name: name.trim(),
      group: group.trim() || '自选定制',
      expr: expr.trim(),
      unit: unit.trim(),
      decimals: Number.isFinite(Number(decimals)) ? Number(decimals) : 2,
      scale: Number.isFinite(Number(scale)) && Number(scale) !== 0 ? Number(scale) : 1,
    });
    setCode(`88${Math.floor(1000 + Math.random() * 8999)}`);
    setName('');
    setExpr('');
  };

  return (
    <div className="pt-modal-mask" onClick={onClose}>
      <div className="pt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pt-modal-hd">
          <b>选股中心 · 看板上市 / 全量指标 / 自定义 PromQL</b>
          <div className="pt-seg" style={{ marginLeft: 'auto' }}>
            <button type="button" className={tab === 'dashboards' ? 'on' : ''} onClick={() => setTab('dashboards')}>
              看板上市 ({dashboards.length})
            </button>
            <button type="button" className={tab === 'metrics' ? 'on' : ''} onClick={() => setTab('metrics')}>
              全量指标 ({metricNames.length})
            </button>
            <button type="button" className={tab === 'custom' ? 'on' : ''} onClick={() => setTab('custom')}>
              自定义 ({customMetrics.length})
            </button>
          </div>
          <button type="button" className="pt-tbtn" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="pt-modal-bd">
          {tab === 'dashboards' && (
            <>
              <div style={{ fontSize: 12, color: 'var(--dim)' }}>
                把 Grafana 现有看板里的所有 Prometheus 面板一键提取为行情个股（支持变量自动展开与单位换算）：
              </div>
              {dashboards.length === 0 && (
                <div style={{ padding: 18, textAlign: 'center', color: 'var(--fade)' }}>
                  当前未搜索到现有看板，或无权限访问 `/api/search`。你仍可使用右侧「全量指标」或「自定义 PromQL」。
                </div>
              )}
              {dashboards.map((d) => {
                const imported = importedDashboardUids.includes(d.uid);
                return (
                  <div className="pt-pick-row" key={d.uid}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: 'var(--txt-hi)', fontWeight: 600 }}>{d.title}</div>
                      <div style={{ fontSize: 11, color: 'var(--fade)', fontFamily: 'var(--mono)' }}>
                        uid: {d.uid} {d.folderTitle ? `· ${d.folderTitle}` : ''}{' '}
                        {d.tags.length ? `· [${d.tags.join(', ')}]` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`pt-tbtn ${imported ? 'on' : ''}`}
                      disabled={busyUid === d.uid}
                      onClick={async () => {
                        setBusyUid(d.uid);
                        try {
                          await onToggleDashboard(d);
                        } finally {
                          setBusyUid(null);
                        }
                      }}
                    >
                      {busyUid === d.uid ? '同步中…' : imported ? '已上市 ✓ (点击移除)' : '+ 一键上市'}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'metrics' && (
            <>
              <input
                className="pt-input"
                placeholder="输入 Prometheus 指标名关键词（如 pf_conns、probe_、node_、catwrt_、ups_）"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <div style={{ fontSize: 11, color: 'var(--fade)' }}>
                共 {metricNames.length} 个指标，展示前 {filteredMetrics.length} 条；点击「+ 加入自选」自动识别 Counter/Gauge。
              </div>
              {filteredMetrics.map((mName) => {
                const added = Array.from(existingExprs).some((ex) => ex.includes(mName));
                return (
                  <div className="pt-pick-row" key={mName} style={{ padding: '5px 9px' }}>
                    <span style={{ flex: 1, fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--txt-hi2)' }}>
                      {mName}
                    </span>
                    <button
                      type="button"
                      className={`pt-tbtn ${added ? 'on' : ''}`}
                      onClick={() => handleQuickAddMetric(mName)}
                    >
                      {added ? '已关注 (再加一条)' : '+ 加入自选'}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'custom' && (
            <>
              <form onSubmit={handleSubmitCustom} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="pt-form-grid">
                  <input
                    className="pt-input"
                    placeholder="股票代码 (如 880001)"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                  <input
                    className="pt-input"
                    placeholder="个股名称 (如 宽带下行 Mbps) *"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                  <input
                    className="pt-input"
                    placeholder="板块分组 (如 自选定制)"
                    value={group}
                    onChange={(e) => setGroup(e.target.value)}
                  />
                  <input
                    className="pt-input"
                    placeholder="单位 (如 Mbps / % / ms)"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                  />
                  <input
                    className="pt-input"
                    placeholder="小数位数 (默认 2)"
                    value={decimals}
                    onChange={(e) => setDecimals(e.target.value)}
                  />
                  <input
                    className="pt-input"
                    placeholder="倍率 scale (如 1e-6)"
                    value={scale}
                    onChange={(e) => setScale(e.target.value)}
                  />
                </div>
                <input
                  className="pt-input"
                  placeholder='PromQL 表达式 * (如 rate(net_bytes_recv{interface="pppoe0"}[1m]) * 8)'
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  required
                />
                <div>
                  <button type="submit" className="pt-tbtn on">
                    + 添加自定义个股
                  </button>
                </div>
              </form>

              {customMetrics.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                  <div style={{ fontSize: 11, color: 'var(--fade)' }}>已添加的自定义个股：</div>
                  {customMetrics.map((c) => (
                    <div className="pt-pick-row" key={c.code}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ color: 'var(--txt-hi)', fontSize: 12 }}>
                          <span style={{ color: 'var(--gold)', fontFamily: 'var(--mono)', marginRight: 6 }}>
                            {c.code}
                          </span>
                          {c.name} <span style={{ color: 'var(--fade)' }}>({c.group})</span>
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--dim)',
                            fontFamily: 'var(--mono)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {c.expr}
                        </div>
                      </div>
                      <button type="button" className="pt-tbtn" onClick={() => onRemoveCustomMetric(c.code)}>
                        退市删除
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
