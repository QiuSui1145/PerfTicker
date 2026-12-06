# PerfTicker · Grafana App 插件版

把 [PerfTicker](https://github.com/QiuSui1145/PerfTicker) 的**证券行情终端**搬进了 Grafana（支持 Grafana 10 / 11 / 12 / 13+）：
直接在 Grafana 左侧菜单打开 `/a/qiusui-perfticker-app`，复用现有登录鉴权与 Prometheus 数据源，把服务器、路由器、GPU、探测探针乃至任意自定义指标做成实时 K 线看盘终端。

> 严格零污染：CSS 样式全部隔离在 `.pt-root` 作用域并在离开页面时卸载，不会影响原版 Grafana 看板、登录页或其他团队成员的正常使用。

## 功能特性

- **原汁原味证券终端**：8 格指数条、左侧自选板块分组、OHLC 实心蜡烛图 + MA5/10/20 + 量能柱 + 金十字光标、Top 10 主力动向、逐笔成交异动流水、可排序/搜索的沪深个股列表与底部跑马灯。
- **奇奇怪怪的 Grafana 也能用（自适应探测）**：
  - 自动识别 **OPNsense / Telegraf**（CPU、内存、宽带 `pppoe0`/`vtnet*`、PF 防火墙并发连接、Ping 延迟）
  - 自动识别 **CatWrt / OpenWrt 旁路由**（`catwrt_net_bytes_*`）
  - 自动识别 **Linux `node_exporter` / Windows Exporter / GPU（DCGM & nvidia-smi）/ Blackbox / 容器**
  - 自动过滤已停采的历史僵尸序列（避免满屏 `—`）
  - 自动打捞非标自定义 Exporter 指标（`扩展指标` 板块）
  - 仅依赖 Prometheus 引擎自身指标（`up`、`scrape_duration_seconds`、`prometheus_tsdb_*`）也能兜底开盘
- **现有看板一键上市**：打开「选股/看板」可将 Grafana 中任意现有 Dashboard 的 PromQL 面板一键同步为行情个股（自动展开模板变量与换算单位）。
- **离线演示模式**：没有任何 Prometheus 数据源时自动进入模拟行情，开箱即看。
- **严格兼容内网与反向代理**：所有查询通过 Grafana 统一 `/api/ds/query` 批量接口（兼容 Viewer 只读权限、子路径反代、锁定 `/resources` 的实例），零外部 CDN 请求。

## 安装部署

### 1. 构建插件（或直接下载 Release 压缩包）

```bash
cd grafana
npm install
npm run build
```

构建产物位于 `grafana/dist/`。

### 2. 部署到 Grafana

**方式 A：Docker / Docker Compose（推荐）**

参见 [`docker-compose.example.yml`](docker-compose.example.yml)：

1. 将 `grafana/dist/` 挂载到容器内 `/var/lib/grafana/plugins/qiusui-perfticker-app`
2. 设置环境变量：
   ```env
   GF_PLUGINS_ALLOW_LOADING_UNSIGNED_PLUGINS=qiusui-perfticker-app
   ```
3. 重启 Grafana 容器。

**方式 B：Linux 物理机 / 虚拟机部署**

1. 将 `grafana/dist/` 复制到 Grafana 插件目录（通常为 `/var/lib/grafana/plugins/qiusui-perfticker-app`）：
   ```bash
   sudo mkdir -p /var/lib/grafana/plugins/qiusui-perfticker-app
   sudo cp -r grafana/dist/* /var/lib/grafana/plugins/qiusui-perfticker-app/
   ```
2. 编辑 `/etc/grafana/grafana.ini`，在 `[plugins]` 下放行未签名插件：
   ```ini
   [plugins]
   allow_loading_unsigned_plugins = qiusui-perfticker-app
   ```
3. 重启服务：
   ```bash
   sudo systemctl restart grafana-server
   ```

### 3. 启用插件

1. 使用管理员账号登录 Grafana
2. 进入 **管理 (Administration) → 插件与数据 (Plugins and data) → 插件 (Plugins)**
3. 搜索 `PerfTicker`，点击 **Enable（启用）**
4. 左侧菜单将出现 **PerfTicker 性能行情终端**，点击即可开盘（也可在插件配置页设置默认数据源和默认同步的看板）。

## 快捷键

- `空格`：暂停 / 继续实时轮询
- `1` - `6`：切换 K 线周期（10秒K / 30秒K / 1分K / 5分K / 15分K / 1时K）
- `C`：一键切换 **红涨绿跌（A 股）** / **绿涨红跌（国际）**
- `E`：显示 / 隐藏 **营收中心**
- `Ctrl + F`：聚焦个股搜索框（`Esc` 清空或关闭弹窗）

## 开发与测试

```bash
cd grafana
npm install
npm run typecheck   # TypeScript 严格类型检查
npm test            # Vitest 单元测试
npm run build       # 生产构建（输出 AMD 模块到 dist/）
```

## 许可

继承上游 [GPL-3.0](../LICENSE) 开源协议。原版作者 **QiuSui / QiuSui_Studio**。
