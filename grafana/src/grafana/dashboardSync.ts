import { MetricDef } from '../types';
import { mapGrafanaUnit } from '../engine/format';

interface DashboardTarget {
  expr?: string;
  hide?: boolean;
  legendFormat?: string;
  datasource?: { uid?: string; type?: string };
}

interface DashboardPanel {
  id?: number;
  title?: string;
  type?: string;
  targets?: DashboardTarget[];
  panels?: DashboardPanel[];
  fieldConfig?: {
    defaults?: {
      unit?: string;
      decimals?: number;
    };
  };
}

interface TemplateVariable {
  name?: string;
  current?: { value?: string | string[] };
  query?: string;
}

export function resolveTemplateVars(expr: string, templatingList: TemplateVariable[] = []): string {
  let out = expr
    .replace(/\$__rate_interval\b|\$\{__rate_interval\}/g, '1m')
    .replace(/\$__interval\b|\$\{__interval\}/g, '1m')
    .replace(/\$__range_s\b|\$\{__range_s\}/g, '3600')
    .replace(/\$__range\b|\$\{__range\}/g, '1h');

  for (const v of templatingList) {
    if (!v?.name) {
      continue;
    }
    const rawVal = Array.isArray(v.current?.value) ? v.current?.value[0] : v.current?.value;
    const val = typeof rawVal === 'string' && rawVal !== '$__all' ? rawVal : '.*';
    const escapedName = v.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out
      .replace(new RegExp(`\\$\\{${escapedName}(?::[^}]*)?\\}`, 'g'), val)
      .replace(new RegExp(`\\$${escapedName}\\b`, 'g'), val);
  }
  return out;
}

function collectPanels(panels: DashboardPanel[] | undefined, acc: DashboardPanel[] = []): DashboardPanel[] {
  if (!Array.isArray(panels)) {
    return acc;
  }
  for (const p of panels) {
    if (p.type === 'row' && Array.isArray(p.panels)) {
      collectPanels(p.panels, acc);
      continue;
    }
    if (Array.isArray(p.targets) && p.targets.length > 0) {
      acc.push(p);
    }
    if (Array.isArray(p.panels) && p.panels.length > 0) {
      collectPanels(p.panels, acc);
    }
  }
  return acc;
}

function cleanLegendName(panelTitle: string, legendFormat?: string, targetIdx = 0, totalTargets = 1): string {
  if (!legendFormat || totalTargets === 1) {
    return panelTitle;
  }
  const cleaned = legendFormat
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-·:]+|[\s\-·:]+$/g, '');
  if (!cleaned) {
    return `${panelTitle} #${targetIdx + 1}`;
  }
  return `${panelTitle} · ${cleaned}`;
}

export function extractMetricsFromDashboard(
  dashboard: Record<string, unknown>,
  startCode = 800001
): MetricDef[] {
  const title = typeof dashboard.title === 'string' && dashboard.title ? dashboard.title : '导入看板';
  const shortGroup = `看板 · ${title.length > 10 ? title.slice(0, 10) : title}`;
  const templating = ((dashboard.templating as { list?: TemplateVariable[] })?.list) || [];
  const rawPanels = collectPanels(dashboard.panels as DashboardPanel[] | undefined);

  const out: MetricDef[] = [];
  const seenNames = new Map<string, number>();
  let seq = 0;

  for (const panel of rawPanels) {
    const panelTitle = (panel.title || `面板 ${panel.id ?? seq + 1}`).trim();
    const rawUnit = panel.fieldConfig?.defaults?.unit;
    const rawDec = panel.fieldConfig?.defaults?.decimals;
    const visibleTargets = (panel.targets || []).filter((t) => !t.hide && typeof t.expr === 'string' && t.expr.trim());

    visibleTargets.forEach((t, idx) => {
      const resolvedExpr = resolveTemplateVars(t.expr!.trim(), templating);
      if (!resolvedExpr) {
        return;
      }
      const mapped = mapGrafanaUnit(rawUnit, resolvedExpr);
      let name = cleanLegendName(panelTitle, t.legendFormat, idx, visibleTargets.length);
      const count = seenNames.get(name) || 0;
      seenNames.set(name, count + 1);
      if (count > 0) {
        name = `${name} (${count + 1})`;
      }

      const code = String(startCode + seq).padStart(6, '0');
      seq += 1;
      out.push({
        code,
        name: name.length > 26 ? `${name.slice(0, 24)}…` : name,
        group: shortGroup,
        unit: mapped.unit,
        decimals: typeof rawDec === 'number' ? rawDec : mapped.decimals,
        title: `${title} / ${name}`,
        expr: resolvedExpr,
        scale: mapped.scale,
        source: 'dashboard',
      });
    });
  }

  return out;
}
