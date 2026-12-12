import { MetricDef, SeriesData } from '../types';
import { buildCandles, ma } from './candles';
import { chgClass, deltaText, fmt } from './format';

const MONO = '"LXGW WenKai Mono", "JetBrains Mono", ui-monospace, "SF Mono", Consolas, monospace';

export interface MainChartOpts {
  metric: MetricDef | undefined;
  series: SeriesData | undefined;
  periodMs: number;
  intervalMs: number;
  upRed: boolean;
  dark: boolean;
  hoverX: number | null;
  hoverY: number | null;
}

export function drawSparkline(cv: HTMLCanvasElement | null, data: number[] | undefined, color: string): void {
  if (!cv) {
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth || cv.width || 56;
  const h = cv.clientHeight || cv.height || 16;
  const targetW = Math.max(1, Math.round(w * dpr));
  const targetH = Math.max(1, Math.round(h * dpr));
  if (cv.width !== targetW || cv.height !== targetH) {
    cv.width = targetW;
    cv.height = targetH;
  }
  const g = cv.getContext('2d');
  if (!g) {
    return;
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  if (!data || data.length < 2) {
    return;
  }

  let mn = Infinity;
  let mx = -Infinity;
  for (const v of data) {
    if (!Number.isFinite(v)) {
      continue;
    }
    if (v < mn) {
      mn = v;
    }
    if (v > mx) {
      mx = v;
    }
  }
  if (!Number.isFinite(mn) || !Number.isFinite(mx)) {
    return;
  }
  if (mx - mn < 1e-9) {
    mx = mn + 1;
  }

  const pad = 1.5;
  g.beginPath();
  let started = false;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (!Number.isFinite(v)) {
      continue;
    }
    const x = (i / (data.length - 1)) * (w - 2) + 1;
    const y = h - pad - ((v - mn) / (mx - mn)) * (h - pad * 2);
    if (!started) {
      g.moveTo(x, y);
      started = true;
    } else {
      g.lineTo(x, y);
    }
  }
  if (!started) {
    return;
  }

  g.strokeStyle = color;
  g.lineWidth = 1;
  g.globalAlpha = 0.95;
  g.stroke();

  g.globalAlpha = 0.12;
  g.lineTo(w - 1, h);
  g.lineTo(1, h);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.globalAlpha = 1;
}

export function drawMainChart(
  cv: HTMLCanvasElement | null,
  tipEl: HTMLDivElement | null,
  opts: MainChartOpts
): void {
  if (!cv) {
    return;
  }
  const parent = cv.parentElement;
  const box = parent ? parent.getBoundingClientRect() : cv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(120, box.width);
  const H = Math.max(120, box.height);
  const targetW = Math.round(W * dpr);
  const targetH = Math.round(H * dpr);
  if (cv.width !== targetW || cv.height !== targetH) {
    cv.width = targetW;
    cv.height = targetH;
  }

  const g = cv.getContext('2d');
  if (!g) {
    return;
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);

  const { metric: m, series: ser, periodMs, intervalMs, upRed, dark, hoverX, hoverY } = opts;
  const period = Math.max(periodMs, intervalMs);
  const candles = ser ? buildCandles(ser.ms, ser.v, period) : [];

  const cBg = dark ? '#070a0f' : '#fbfcfe';
  const cGrid = dark ? '#141a25' : '#edf1f7';
  const cTxt = dark ? '#8b97a8' : '#7e8b9e';
  const cLine = dark ? '#232c3b' : '#d2dae6';
  const cHi = dark ? '#e9eff8' : '#101724';

  g.fillStyle = cBg;
  g.fillRect(0, 0, W, H);

  const padR = 68;
  const padL = 8;
  const padT = 22;
  const padB = 20;
  const volH = Math.max(34, H * 0.2);
  const priceH = Math.max(40, H - padT - padB - volH - 8);
  const plotW = Math.max(40, W - padL - padR);
  const priceTop = padT;
  const priceBot = padT + priceH;
  const volTop = priceBot + 8;
  const volBot = H - padB;

  if (!candles.length || !m) {
    g.fillStyle = cTxt;
    g.font = `13px ${MONO}`;
    g.fillText('等待行情数据…', padL + 14, H / 2);
    if (tipEl) {
      tipEl.style.opacity = '0';
    }
    return;
  }

  let mn = Infinity;
  let mx = -Infinity;
  for (const c of candles) {
    if (c.l < mn) {
      mn = c.l;
    }
    if (c.h > mx) {
      mx = c.h;
    }
  }
  const span = Math.max(mx - mn, Math.abs(mx) * 0.002, 1e-6);
  const padP = span * 0.08;
  mn -= padP;
  mx += padP;

  const Y = (v: number) => priceBot - ((v - mn) / (mx - mn)) * priceH;
  const stepX = plotW / candles.length;
  const X = (idx: number) => padL + (idx + 0.5) * stepX;
  const cw = Math.max(1.5, Math.min(14, stepX * 0.68));

  // Grid + right price axis
  g.strokeStyle = cGrid;
  g.lineWidth = 1;
  g.font = `10px ${MONO}`;
  g.fillStyle = cTxt;
  g.textAlign = 'left';
  for (let i = 0; i <= 4; i++) {
    const y = priceTop + (priceH * i) / 4;
    g.beginPath();
    g.moveTo(padL, y + 0.5);
    g.lineTo(padL + plotW, y + 0.5);
    g.stroke();
    const val = mx - ((mx - mn) * i) / 4;
    g.fillText(fmt(val, m.decimals), padL + plotW + 6, y + 3.5);
  }

  // Volume separator
  g.strokeStyle = cLine;
  g.beginPath();
  g.moveTo(padL, volTop - 0.5);
  g.lineTo(padL + plotW, volTop - 0.5);
  g.stroke();

  // Time axis
  const tN = Math.min(6, candles.length);
  g.fillStyle = cTxt;
  for (let i = 0; i < tN; i++) {
    const idx = Math.floor((i * (candles.length - 1)) / Math.max(tN - 1, 1));
    const c = candles[idx];
    const t = new Date(c.b * period);
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    const ss = String(t.getSeconds()).padStart(2, '0');
    const lbl =
      period >= 3600000
        ? `${String(t.getMonth() + 1).padStart(2, '0')}/${String(t.getDate()).padStart(2, '0')} ${hh}:${mm}`
        : period >= 60000
          ? `${hh}:${mm}`
          : `${hh}:${mm}:${ss}`;
    const x = X(idx);
    g.textAlign = i === 0 ? 'left' : i === tN - 1 ? 'right' : 'center';
    g.fillText(lbl, x, H - 6);
  }
  g.textAlign = 'left';

  // Volume bars
  const volMax = Math.max(...candles.map((c) => c.vol), 1);
  candles.forEach((c, i) => {
    const hgt = Math.max(1, (c.vol / volMax) * (volBot - volTop - 2));
    const up = c.c >= c.o;
    g.fillStyle = up === upRed ? 'rgba(255,77,79,.55)' : 'rgba(0,192,139,.55)';
    const x = X(i);
    g.fillRect(x - cw / 2, volBot - hgt, cw, hgt);
  });

  // MA lines & top-left legend
  const mas: Array<[number, string, Array<number | null>]> = [
    [5, '#f2c14e', ma(candles, 5)],
    [10, '#4d8dff', ma(candles, 10)],
    [20, '#a074ff', ma(candles, 20)],
  ];
  for (const [, col, arr] of mas) {
    g.beginPath();
    let started = false;
    arr.forEach((v, i) => {
      if (v == null) {
        return;
      }
      const x = X(i);
      const y = Y(v);
      if (!started) {
        g.moveTo(x, y);
        started = true;
      } else {
        g.lineTo(x, y);
      }
    });
    g.strokeStyle = col;
    g.lineWidth = 1;
    g.globalAlpha = 0.85;
    g.stroke();
    g.globalAlpha = 1;
  }

  // Candles
  candles.forEach((c, i) => {
    const x = X(i);
    const up = c.c >= c.o;
    const col = up === upRed ? '#ff4d4f' : '#00c08b';
    g.strokeStyle = col;
    g.fillStyle = col;
    g.lineWidth = 1;

    g.beginPath();
    g.moveTo(Math.round(x) + 0.5, Math.round(Y(c.h)));
    g.lineTo(Math.round(x) + 0.5, Math.round(Y(c.l)));
    g.stroke();

    const y1 = Y(Math.max(c.o, c.c));
    const y2 = Y(Math.min(c.o, c.c));
    const hh = Math.max(1.5, y2 - y1);
    g.fillRect(Math.round(x - cw / 2), Math.round(y1), Math.max(1.5, Math.round(cw)), Math.round(hh));
  });

  // Latest price line & right-axis tag
  const last = candles[candles.length - 1];
  const lastUp = last.c >= last.o;
  const lastCol = lastUp === upRed ? '#ff4d4f' : '#00c08b';
  const yLast = Y(last.c);
  g.setLineDash([3, 3]);
  g.strokeStyle = lastCol;
  g.globalAlpha = 0.7;
  g.beginPath();
  g.moveTo(padL, yLast);
  g.lineTo(padL + plotW, yLast);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;

  g.fillStyle = lastCol;
  g.fillRect(padL + plotW + 2, yLast - 8, padR - 4, 16);
  g.fillStyle = '#0a0d13';
  g.font = `600 10.5px ${MONO}`;
  g.fillText(fmt(last.c, m.decimals), padL + plotW + 5, yLast + 3.5);

  // Determine active candle index for legend + crosshair
  let activeIdx = candles.length - 1;
  const hovering = hoverX != null && hoverX >= padL && hoverX <= padL + plotW;
  if (hovering && hoverX != null) {
    activeIdx = Math.max(0, Math.min(candles.length - 1, Math.round((hoverX - padL) / stepX - 0.5)));
  }

  // Top-left MA legend
  let lx = padL + 4;
  g.font = `10.5px ${MONO}`;
  for (const [n, col, arr] of mas) {
    const val = arr[activeIdx];
    const txt = `MA${n}:${val != null ? fmt(val, m.decimals) : '—'}`;
    g.fillStyle = col;
    g.fillText(txt, lx, 14);
    lx += g.measureText(txt).width + 12;
  }

  // Crosshair & tooltip
  if (hovering && hoverX != null && tipEl) {
    const c = candles[activeIdx];
    const x = X(activeIdx);
    g.strokeStyle = dark ? 'rgba(242,193,78,.55)' : 'rgba(180,140,20,.6)';
    g.setLineDash([2, 3]);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, priceTop);
    g.lineTo(x, volBot);
    g.stroke();
    const yy = hoverY != null ? hoverY : Y(c.c);
    g.beginPath();
    g.moveTo(padL, yy);
    g.lineTo(padL + plotW, yy);
    g.stroke();
    g.setLineDash([]);

    const d = c.c - c.o;
    const t = new Date(c.b * period);
    const timeStr = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')}`;
    const dCls = chgClass(d, upRed);
    const upCss = upRed ? '#ff4d4f' : '#00c08b';
    const downCss = upRed ? '#00c08b' : '#ff4d4f';
    tipEl.innerHTML =
      `<span style="color:${cTxt}">${timeStr}</span><br>` +
      `开 <b style="color:${cHi}">${fmt(c.o, m.decimals)}</b>　高 <b style="color:${upCss}">${fmt(c.h, m.decimals)}</b><br>` +
      `低 <b style="color:${downCss}">${fmt(c.l, m.decimals)}</b>　收 <b style="color:${cHi}">${fmt(c.c, m.decimals)}</b><br>` +
      `涨跌 <b class="${dCls}">${deltaText(d, m)}</b>`;
    tipEl.style.opacity = '1';
    const tw = tipEl.offsetWidth || 136;
    const th = tipEl.offsetHeight || 74;
    let left = x + 14;
    if (left + tw > W - 6) {
      left = Math.max(6, x - tw - 14);
    }
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${Math.max(6, Math.min(H - th - 6, yy - 10))}px`;
  } else if (tipEl) {
    tipEl.style.opacity = '0';
  }
}
