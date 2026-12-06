import { GrafanaAlertItem, MetricDef, SeriesData, TapeEvent, TargetInfo } from '../types';
import { fmt } from './format';

export interface TapeContext {
  metrics: MetricDef[];
  values: Record<string, number>;
  series: Record<string, SeriesData>;
  targets: TargetInfo[];
  prevTargetState: Map<string, boolean>;
  alerts: GrafanaAlertItem[];
  prevAlertKeys: Set<string>;
  lastEventAt: Map<string, number>;
  nowMs: number;
}

function formatTime(ms: number): string {
  const t = new Date(ms);
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')}`;
}

export function collectTapeEvents(ctx: TapeContext): TapeEvent[] {
  const events: TapeEvent[] = [];
  const tStr = formatTime(ctx.nowMs);

  const emit = (dedupKey: string, txt: string, dir: -1 | 0 | 1, cooldownMs = 45000) => {
    const prev = ctx.lastEventAt.get(dedupKey) || 0;
    if (ctx.nowMs - prev < cooldownMs) {
      return;
    }
    ctx.lastEventAt.set(dedupKey, ctx.nowMs);
    events.push({
      t: tStr,
      txt,
      dir,
      k: `${ctx.nowMs}-${dedupKey}-${Math.random().toString(36).slice(2, 6)}`,
    });
  };

  // 1. Target UP / DOWN transitions
  for (const tgt of ctx.targets) {
    const key = `${tgt.job}/${tgt.instance}`;
    const prevUp = ctx.prevTargetState.get(key);
    if (prevUp !== undefined && prevUp !== tgt.up) {
      if (tgt.up) {
        emit(`tgt-${key}`, `${tgt.job} (${tgt.instance}) 恢复上市`, 1, 5000);
      } else {
        emit(`tgt-${key}`, `${tgt.job} (${tgt.instance}) 停牌离线`, -1, 5000);
      }
    }
    ctx.prevTargetState.set(key, tgt.up);
  }

  // 2. Grafana Alertmanager firing alerts
  const nextAlertKeys = new Set<string>();
  for (const al of ctx.alerts) {
    nextAlertKeys.add(al.key);
    if (!ctx.prevAlertKeys.has(al.key)) {
      emit(`alert-${al.key}`, `告警触发: ${al.name}`, 1, 60000);
    }
  }
  ctx.prevAlertKeys.clear();
  nextAlertKeys.forEach((k) => ctx.prevAlertKeys.add(k));

  // 3. Threshold & statistical spike detection on watched metrics
  for (const m of ctx.metrics) {
    const v = ctx.values[m.code];
    if (v == null || !Number.isFinite(v)) {
      continue;
    }

    if (m.alertHigh != null && v >= m.alertHigh) {
      emit(`hi-${m.code}`, `${m.name} ${fmt(v, m.decimals)}${m.unit} 触及涨停预警`, 1, 60000);
      continue;
    }
    if (m.alertLow != null && v <= m.alertLow) {
      emit(`lo-${m.code}`, `${m.name} ${fmt(v, m.decimals)}${m.unit} 跌停告急`, -1, 60000);
      continue;
    }

    const ser = ctx.series[m.code];
    if (ser && ser.v.length >= 12) {
      const recent = ser.v.slice(-13, -1);
      const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
      const variance = recent.reduce((a, b) => a + (b - avg) * (b - avg), 0) / recent.length;
      const std = Math.sqrt(variance);
      const diff = v - avg;
      if (Math.abs(diff) > Math.max(std * 2.8, Math.abs(avg) * 0.3, 1) && Math.abs(avg) > 1e-4) {
        if (diff > 0) {
          emit(`spk-${m.code}`, `${m.name} 放量拉升至 ${fmt(v, m.decimals)}${m.unit}`, 1, 40000);
        } else {
          emit(`spk-${m.code}`, `${m.name} 急跌至 ${fmt(v, m.decimals)}${m.unit}`, -1, 40000);
        }
      }
    }
  }

  return events.slice(0, 6);
}
