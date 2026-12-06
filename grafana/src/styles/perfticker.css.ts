export const PERFTICKER_CSS = `
/* PerfTicker Grafana App Plugin · Scoped strictly under .pt-root */
.pt-root {
  --bg-deep: #06080c;
  --bg: #0a0d13;
  --panel: #0e121a;
  --panel-hi: #121721;
  --panel-soft: #151b26;
  --row-hover: #181f2c;
  --row-sel: #1c2433;
  --line: #181f2b;
  --line2: #232c3b;
  --grid: #141a25;
  --title-top: #141923;
  --title-bot: #0b0e15;
  --head-top: #161c27;
  --head-bot: #11161f;
  --txt-hi: #e9eff8;
  --txt: #adb9cb;
  --txt-hi2: #c2ccda;
  --dim: #748193;
  --fade: #5a6678;
  --flat: #9aa6b8;
  --up: #ff4d4f;
  --down: #00c08b;
  --gold: #f2c14e;
  --gold-dim: #a88636;
  --gold-soft: #ffd98a;
  --blue: #4d8dff;
  --purple: #a074ff;
  --cyan: #3ad6d6;
  --warn: #ffa940;
  --mono: "LXGW WenKai Mono", "JetBrains Mono", ui-monospace, "SF Mono", Consolas, monospace;
  --ui: "LXGW WenKai", "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
  --r: 4px;

  position: relative;
  width: 100%;
  box-sizing: border-box;
  background: radial-gradient(1200px 600px at 15% -10%, #101724 0%, var(--bg-deep) 60%), var(--bg-deep);
  color: var(--txt);
  font-family: var(--ui);
  font-size: 13px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
  overflow: hidden;
  padding: 6px;
}

.pt-root.pt-light {
  --bg-deep: #eef1f6;
  --bg: #f5f7fb;
  --panel: #ffffff;
  --panel-hi: #f7f9fc;
  --panel-soft: #eef2f8;
  --row-hover: #f1f5fb;
  --row-sel: #e6ecf6;
  --line: #e3e8f0;
  --line2: #d2dae6;
  --grid: #edf1f7;
  --title-top: #ffffff;
  --title-bot: #f2f5fa;
  --head-top: #f8fafd;
  --head-bot: #eef2f8;
  --txt-hi: #101724;
  --txt: #38445a;
  --txt-hi2: #202c40;
  --dim: #6b7789;
  --fade: #8592a6;
  --flat: #5a6879;
  background: radial-gradient(1200px 600px at 15% -10%, #ffffff 0%, var(--bg-deep) 60%), var(--bg-deep);
}

.pt-root *, .pt-root *::before, .pt-root *::after {
  box-sizing: border-box;
}

.pt-app {
  height: 100%;
  min-height: 580px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: 2200px;
  margin: 0 auto;
}

/* ── 标题栏 ───────────────────────────── */
.pt-titlebar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border: 1px solid var(--line2);
  border-radius: var(--r);
  background: linear-gradient(180deg, var(--title-top), var(--title-bot));
  box-shadow: 0 1px 0 rgba(255,255,255,.03) inset, 0 6px 18px rgba(0,0,0,.25);
  flex: none;
  flex-wrap: wrap;
}
.pt-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: var(--txt-hi);
  letter-spacing: .3px;
}
.pt-brand b { font-weight: 600; white-space: nowrap; }
.pt-logo {
  width: 22px;
  height: 22px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  background: linear-gradient(145deg, #e2464a, #8f1f28);
  color: #ffd98a;
  font: 700 11px/1 var(--mono);
  letter-spacing: -.5px;
  box-shadow: 0 0 14px rgba(255,77,79,.35);
  flex: none;
}

.pt-select {
  background: var(--bg);
  border: 1px solid var(--line2);
  border-radius: 4px;
  color: var(--txt-hi2);
  font-family: var(--mono);
  font-size: 11px;
  padding: 3px 7px;
  outline: none;
  max-width: 170px;
  cursor: pointer;
}
.pt-select:focus, .pt-select:hover { border-color: var(--gold-dim); }

.pt-tstat {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--dim);
  font-family: var(--mono);
}
.pt-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--down);
  box-shadow: 0 0 8px var(--down);
  animation: pt-pulse 2s infinite;
}
.pt-dot.off {
  background: var(--warn);
  box-shadow: 0 0 8px var(--warn);
  animation: none;
}
@keyframes pt-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }

.pt-badge-demo {
  font: 600 10px/1 var(--mono);
  padding: 3px 6px;
  border-radius: 3px;
  background: rgba(242,193,78,.14);
  border: 1px solid var(--gold-dim);
  color: var(--gold);
}

.pt-tbtns {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.pt-seg {
  display: flex;
  border: 1px solid var(--line2);
  border-radius: 4px;
  overflow: hidden;
}
.pt-seg button {
  background: transparent;
  border: 0;
  color: var(--dim);
  font-family: var(--mono);
  font-size: 11px;
  padding: 4px 7px;
  cursor: pointer;
  transition: .15s;
}
.pt-seg button:hover { color: var(--txt-hi); background: var(--row-hover); }
.pt-seg button.on { color: #0a0d13; background: var(--gold); font-weight: 600; }
.pt-light .pt-seg button.on { color: #fff; background: #b8860b; }

.pt-tbtn {
  background: transparent;
  border: 1px solid var(--line2);
  color: var(--dim);
  border-radius: 4px;
  padding: 4px 8px;
  font-size: 11px;
  cursor: pointer;
  transition: .15s;
  font-family: var(--ui);
  white-space: nowrap;
}
.pt-tbtn:hover { color: var(--txt-hi); border-color: var(--dim); }
.pt-tbtn.on { color: var(--gold); border-color: var(--gold-dim); background: rgba(242,193,78,.08); }
.pt-clock {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--gold);
  letter-spacing: .5px;
  min-width: 68px;
  text-align: right;
}

/* ── 指数条 ───────────────────────────── */
.pt-indices {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 6px;
  flex: none;
}
.pt-idx {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--r);
  background: linear-gradient(180deg, var(--panel-hi), var(--panel));
  padding: 6px 8px 4px;
  cursor: pointer;
  transition: border-color .15s;
}
.pt-idx:hover { border-color: var(--line2); }
.pt-idx.sel { border-color: var(--gold-dim); box-shadow: 0 0 0 1px rgba(242,193,78,.15) inset; }
.pt-idx .k { font-size: 11px; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pt-idx .v { font: 600 17px/1.25 var(--mono); color: var(--txt-hi); letter-spacing: -.5px; }
.pt-idx .d { font: 11px var(--mono); }
.pt-idx canvas { position: absolute; right: 6px; bottom: 4px; width: 68px; height: 20px; opacity: .9; pointer-events: none; }

.pt-root .up { color: var(--up) !important; }
.pt-root .down { color: var(--down) !important; }
.pt-root .flat { color: var(--flat) !important; }

/* ── 主栅格 ───────────────────────────── */
.pt-grid {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 276px minmax(0, 1fr) 300px;
  gap: 6px;
}
.pt-panel {
  background: linear-gradient(180deg, var(--panel-hi), var(--panel));
  border: 1px solid var(--line);
  border-radius: var(--r);
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.pt-ph {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 9px;
  font-size: 12px;
  color: var(--txt-hi2);
  font-weight: 600;
  background: linear-gradient(180deg, var(--head-top), var(--head-bot));
  border-bottom: 1px solid var(--line);
  flex: none;
  letter-spacing: .4px;
}
.pt-ph .sub {
  font-weight: 400;
  color: var(--fade);
  font-size: 10.5px;
  font-family: var(--mono);
}

/* 自选 */
.pt-watch-list { overflow-y: auto; flex: 1; scrollbar-width: thin; }
.pt-grp {
  padding: 4px 9px 3px;
  font-size: 10.5px;
  color: var(--fade);
  letter-spacing: 1.2px;
  background: var(--bg);
  position: sticky;
  top: 0;
  z-index: 2;
  border-bottom: 1px solid var(--line);
}
.pt-wrow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 30px 48px 54px;
  align-items: center;
  gap: 3px;
  padding: 4px 6px;
  cursor: pointer;
  border-bottom: 1px solid rgba(24,31,43,.45);
  transition: background .1s;
}
.pt-light .pt-wrow { border-bottom-color: rgba(210,218,230,.6); }
.pt-wrow:hover { background: var(--row-hover); }
.pt-wrow.sel { background: var(--row-sel); box-shadow: 2px 0 0 var(--gold) inset; }
.pt-wrow .n { font-size: 11.5px; color: var(--txt); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pt-wrow .n small { color: var(--fade); font-family: var(--mono); font-size: 9.5px; margin-right: 4px; }
.pt-wrow .sp { width: 30px; height: 15px; display: block; }
.pt-wrow .p { font: 11.5px var(--mono); color: var(--txt-hi); text-align: right; white-space: nowrap; }
.pt-wrow .c { font: 9.5px var(--mono); text-align: right; white-space: nowrap; overflow: hidden; }

/* 中间 */
.pt-center { display: flex; flex-direction: column; gap: 6px; min-height: 0; min-width: 0; }
.pt-quote { flex: none; }
.pt-q-top { display: flex; align-items: flex-end; gap: 16px; padding: 7px 12px 5px; flex-wrap: wrap; }
.pt-q-code { font: 11px var(--mono); color: var(--gold); letter-spacing: 1px; display: flex; align-items: center; gap: 8px; }
.pt-q-expr {
  font: 10px var(--mono);
  color: var(--fade);
  max-width: 340px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.pt-q-expr:hover { color: var(--gold); }
.pt-q-name { font-size: 15px; color: var(--txt-hi); font-weight: 600; margin-top: 1px; }
.pt-q-price { font: 600 28px/1.05 var(--mono); color: var(--txt-hi); letter-spacing: -1px; }
.pt-q-chg { font: 12.5px var(--mono); }
.pt-q-fields { display: flex; gap: 18px; margin-left: auto; flex-wrap: wrap; justify-content: flex-end; }
.pt-qf { text-align: right; }
.pt-qf .k { font-size: 10px; color: var(--fade); }
.pt-qf .v { font: 12px var(--mono); color: var(--txt-hi2); }
.pt-periods { display: flex; align-items: center; gap: 8px; padding: 0 12px 7px; }

.pt-chart { position: relative; flex: 1; min-height: 180px; }
.pt-chart canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
.pt-tip {
  position: absolute;
  pointer-events: none;
  opacity: 0;
  transition: opacity .1s;
  background: rgba(9,12,18,.94);
  border: 1px solid var(--line2);
  border-radius: 4px;
  padding: 6px 8px;
  font: 11px/1.55 var(--mono);
  color: var(--txt-hi2);
  box-shadow: 0 8px 24px rgba(0,0,0,.5);
  white-space: nowrap;
  z-index: 5;
}
.pt-light .pt-tip { background: rgba(255,255,255,.97); }

/* 右栏 */
.pt-right { display: flex; flex-direction: column; gap: 6px; min-height: 0; }
.pt-flow { flex: 1.05; min-height: 120px; }
.pt-tape { flex: 1; min-height: 120px; }
.pt-flow-list, .pt-tape-list { overflow-y: auto; flex: 1; padding: 3px 0; scrollbar-width: thin; }
.pt-frow {
  position: relative;
  display: grid;
  grid-template-columns: 18px 1fr auto;
  gap: 6px;
  align-items: center;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
}
.pt-frow:hover { background: var(--row-hover); }
.pt-frow .rk { font: 9px var(--mono); color: var(--bg-deep); background: var(--fade); border-radius: 2px; text-align: center; padding: 1px 0; position: relative; z-index: 1; }
.pt-frow .rk.g1 { background: var(--up); color: #fff; }
.pt-frow .rk.g2 { background: var(--gold); color: #201500; }
.pt-frow .rk.g3 { background: var(--blue); color: #fff; }
.pt-frow .nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--txt); position: relative; z-index: 1; }
.pt-frow .bar { position: absolute; left: 0; top: 1px; bottom: 1px; background: linear-gradient(90deg, rgba(255,77,79,.22), rgba(255,77,79,.02)); z-index: 0; pointer-events: none; }
.pt-frow .pc { font: 10.5px var(--mono); text-align: right; color: var(--txt-hi); position: relative; z-index: 1; }

.pt-trow {
  display: grid;
  grid-template-columns: 48px 14px 1fr;
  gap: 5px;
  padding: 2.5px 8px;
  font-size: 10.5px;
  font-family: var(--mono);
  align-items: center;
}
.pt-trow .tm { color: var(--fade); }
.pt-trow .ic { text-align: center; font-size: 9px; }
.pt-trow .tx { color: var(--txt); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 底部全市场/目标表 */
.pt-procs { flex: 0 0 26%; min-height: 120px; }
.pt-procs .pt-ph input {
  margin-left: auto;
  background: var(--bg);
  border: 1px solid var(--line2);
  border-radius: 3px;
  color: var(--txt-hi);
  font: 11px var(--ui);
  padding: 3px 7px;
  width: 210px;
  outline: none;
}
.pt-procs .pt-ph input:focus { border-color: var(--gold-dim); }
.pt-ptable { overflow-y: auto; flex: 1; scrollbar-width: thin; }
.pt-phead, .pt-prow {
  display: grid;
  grid-template-columns: 64px minmax(140px, 1.3fr) 90px 80px 84px 72px 72px 64px;
  gap: 6px;
  align-items: center;
  padding: 3.5px 9px;
  font-size: 11px;
}
.pt-phead {
  position: sticky;
  top: 0;
  z-index: 3;
  background: var(--head-bot);
  border-bottom: 1px solid var(--line2);
  color: var(--fade);
  font-size: 10px;
  letter-spacing: .5px;
}
.pt-phead span { cursor: pointer; user-select: none; }
.pt-phead span:hover { color: var(--gold); }
.pt-prow {
  border-bottom: 1px solid rgba(24,31,43,.45);
  font-family: var(--mono);
  color: var(--txt);
  cursor: pointer;
}
.pt-light .pt-prow { border-bottom-color: rgba(210,218,230,.5); }
.pt-prow:hover { background: var(--row-hover); }
.pt-prow.sel { background: var(--row-sel); }
.pt-prow .pid { color: var(--gold); }
.pt-prow .pn { font-family: var(--ui); color: var(--txt-hi2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pt-prow .grp-tag { font-size: 10px; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pt-prow canvas { width: 58px; height: 14px; display: block; }

.pt-tgt-head, .pt-tgt-row {
  display: grid;
  grid-template-columns: 140px minmax(180px, 1fr) 80px 90px;
  gap: 8px;
  align-items: center;
  padding: 4px 10px;
  font-size: 11px;
  font-family: var(--mono);
}
.pt-tgt-head {
  position: sticky;
  top: 0;
  background: var(--head-bot);
  border-bottom: 1px solid var(--line2);
  color: var(--fade);
  font-size: 10px;
}
.pt-tgt-row { border-bottom: 1px solid rgba(24,31,43,.45); }

/* 底部跑马灯 */
.pt-statusbar {
  flex: none;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r);
  background: linear-gradient(180deg, var(--head-top), var(--head-bot));
  font: 10.5px var(--mono);
  color: var(--fade);
  overflow: hidden;
}
.pt-statusbar b { color: var(--txt); font-weight: 500; }
.pt-marquee {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  position: relative;
  height: 15px;
  mask-image: linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent);
}
.pt-mq { position: absolute; white-space: nowrap; will-change: transform; }
.pt-mq span { margin-right: 28px; }
.pt-mq .sep { color: var(--line2); }

/* 营收中心 */
.pt-eco { flex: none; }
.pt-eco-body { display: flex; gap: 14px; padding: 6px 10px 7px; flex-wrap: wrap; align-items: center; }
.pt-eco-total { font: 600 19px/1.1 var(--mono); }
.pt-eco-k { font-size: 9.5px; color: var(--fade); }
.pt-eco-bars { display: flex; gap: 10px; margin-left: auto; flex-wrap: wrap; }
.pt-ebar { width: 62px; }
.pt-ebar.dimmed { opacity: 0.35; }
.pt-ebar .lb { font-size: 9.5px; color: var(--dim); display: flex; justify-content: space-between; }
.pt-ebar .tr { height: 4px; background: var(--grid); border-radius: 2px; position: relative; margin-top: 3px; }
.pt-ebar .fl { height: 100%; border-radius: 2px; background: var(--up); transition: width .3s; }
.pt-ebar .be { position: absolute; top: -2px; bottom: -2px; width: 1px; background: var(--gold-dim); }

/* 弹窗（选股/看板导入） */
.pt-modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(4, 6, 10, .75);
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: 16px;
}
.pt-modal {
  width: min(760px, 100%);
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  background: var(--panel);
  border: 1px solid var(--gold-dim);
  border-radius: 6px;
  box-shadow: 0 20px 60px rgba(0,0,0,.65);
  overflow: hidden;
  color: var(--txt);
}
.pt-modal-hd {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: linear-gradient(180deg, var(--head-top), var(--head-bot));
  border-bottom: 1px solid var(--line2);
}
.pt-modal-hd b { color: var(--txt-hi); font-size: 13.5px; }
.pt-modal-bd {
  padding: 12px 14px;
  overflow-y: auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pt-input {
  width: 100%;
  background: var(--bg);
  border: 1px solid var(--line2);
  border-radius: 4px;
  color: var(--txt-hi);
  padding: 6px 9px;
  font-family: var(--mono);
  font-size: 12px;
  outline: none;
}
.pt-input:focus { border-color: var(--gold-dim); }
.pt-pick-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--panel-hi);
}
.pt-pick-row:hover { border-color: var(--line2); }
.pt-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

/* 滚动条 */
.pt-root ::-webkit-scrollbar { width: 7px; height: 7px; }
.pt-root ::-webkit-scrollbar-thumb { background: #222a38; border-radius: 4px; }
.pt-root ::-webkit-scrollbar-thumb:hover { background: #313b4e; }
.pt-root ::-webkit-scrollbar-track { background: transparent; }
.pt-light ::-webkit-scrollbar-thumb { background: #ccd5e2; }

/* 响应式 */
@media (max-width: 1280px) {
  .pt-indices { grid-template-columns: repeat(4, 1fr); }
  .pt-grid { grid-template-columns: 215px minmax(0, 1fr) 250px; }
}
@media (max-width: 900px) {
  .pt-root { overflow: auto; height: auto !important; }
  .pt-app { height: auto; }
  .pt-indices { grid-template-columns: repeat(2, 1fr); }
  .pt-grid { grid-template-columns: 1fr; }
  .pt-watch-list { max-height: 260px; }
  .pt-chart { height: 320px; flex: none; }
  .pt-right { flex-direction: row; }
  .pt-flow, .pt-tape { flex: 1; max-height: 220px; }
  .pt-procs { flex: none; height: 320px; }
  .pt-phead, .pt-prow { grid-template-columns: 58px 1fr 72px 72px; }
  .pt-phead span:nth-child(n+5), .pt-prow > :nth-child(n+5) { display: none; }
  .pt-q-price { font-size: 22px; }
  .pt-q-fields { display: none; }
  .pt-clock { display: none; }
}
`;
