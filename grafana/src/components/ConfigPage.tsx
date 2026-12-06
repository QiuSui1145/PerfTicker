import React, { useEffect, useState } from 'react';
import { AppPluginMeta, PluginConfigPageProps } from '@grafana/data';
import { getBackendSrv } from '@grafana/runtime';
import { DashboardSummary, DatasourceOption, PluginJsonData } from '../types';
import { listDashboards, listPrometheusDatasources } from '../grafana/api';

export const ConfigPage: React.FC<PluginConfigPageProps<AppPluginMeta<PluginJsonData>>> = ({ plugin }) => {
  const initial = (plugin?.meta?.jsonData as PluginJsonData | undefined) || {};
  const [datasources, setDatasources] = useState<DatasourceOption[]>([]);
  const [dashboards, setDashboards] = useState<DashboardSummary[]>([]);

  const [defaultDatasourceUid, setDefaultDatasourceUid] = useState<string>(initial.defaultDatasourceUid || '');
  const [defaultDashboardUid, setDefaultDashboardUid] = useState<string>(initial.defaultDashboardUid || '');
  const [defaultIntervalMs, setDefaultIntervalMs] = useState<number>(initial.defaultIntervalMs || 10000);
  const [defaultUpRed, setDefaultUpRed] = useState<boolean>(initial.defaultUpRed ?? true);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedMsg, setSavedMsg] = useState<string>('');

  useEffect(() => {
    setDatasources(listPrometheusDatasources());
    listDashboards().then(setDashboards);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const id = plugin?.meta?.id || 'qiusui-perfticker-app';
      await getBackendSrv().post(`/api/plugins/${id}/settings`, {
        enabled: true,
        pinned: true,
        jsonData: {
          ...initial,
          defaultDatasourceUid: defaultDatasourceUid || undefined,
          defaultDashboardUid: defaultDashboardUid || undefined,
          defaultIntervalMs,
          defaultUpRed,
        },
      });
      setSavedMsg('配置已保存，刷新页面后对所有用户生效。');
    } catch (err) {
      setSavedMsg(`保存失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 640, padding: '16px 0' }}>
      <h3 style={{ marginBottom: 8 }}>PerfTicker 性能行情终端 · 全局默认配置</h3>
      <p style={{ opacity: 0.75, marginBottom: 20, fontSize: 13 }}>
        配置打开「行情终端」时默认连接的 Prometheus 数据源、自动同步上市的看板及采样/配色偏好。
      </p>

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>默认 Prometheus 数据源</span>
          <select
            value={defaultDatasourceUid}
            onChange={(e) => setDefaultDatasourceUid(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 4 }}
          >
            <option value="">自动选择默认 Prometheus</option>
            {datasources.map((d) => (
              <option key={d.uid} value={d.uid}>
                {d.name} ({d.uid})
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>自动同步上市的看板（可选）</span>
          <select
            value={defaultDashboardUid}
            onChange={(e) => setDefaultDashboardUid(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 4 }}
          >
            <option value="">仅使用自动发现的 Exporter 指标</option>
            {dashboards.map((d) => (
              <option key={d.uid} value={d.uid}>
                {d.title} ({d.uid})
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>默认采样频率</span>
          <select
            value={defaultIntervalMs}
            onChange={(e) => setDefaultIntervalMs(Number(e.target.value))}
            style={{ padding: '7px 10px', borderRadius: 4 }}
          >
            <option value={5000}>5 秒</option>
            <option value={10000}>10 秒</option>
            <option value={15000}>15 秒</option>
            <option value={30000}>30 秒</option>
            <option value={60000}>1 分钟</option>
          </select>
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="checkbox"
            checked={defaultUpRed}
            onChange={(e) => setDefaultUpRed(e.target.checked)}
          />
          <span>默认采用 A 股配色（红涨绿跌；取消勾选为国际绿涨红跌）</span>
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: '8px 18px',
              borderRadius: 4,
              border: '1px solid #a88636',
              background: '#f2c14e',
              color: '#0a0d13',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {saving ? '保存中…' : '保存配置'}
          </button>
          {savedMsg && <span style={{ fontSize: 13 }}>{savedMsg}</span>}
        </div>
      </form>
    </div>
  );
};
