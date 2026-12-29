# 机会坐标外部统计与 SEO 规范

更新日期 `2026-12-29`

## 产品边界

网站不设公开“数据健康”页面，也不把内部链接巡检包装成访客流量监控；访客量、来源路径与 Core Web Vitals 仅通过无 Cookie 边缘统计或搜索引擎控制台查看，站内不新增数据库或用户画像。

## 边缘行为计数（Cloudflare GraphQL + `/metrics/*` + `/go/*`）

- 站内交互事件（`opportunity_open`、`search_used`、`filter_apply`、`source_click`、`save_toggle`、`tab_switch`、`tool_click`、`correction_click`）以同源空 body `POST /metrics/<event>` 发出，返回 `204`；带 `#verify-events` 锚点的回归测试发送至 `/metrics/qa-<event>`，天然与生产数据隔离。
- 工具直达商家。已知工具点击沿用一个空请求 `/metrics/tool_click--<工具>--<入口>`，入口限定 home（工具区）、pick（精选展开）和 detail（详情）。未知组合只记总数。旧版 `/go/<slug>` 的 302 数据单列。
- Cloudflare Free 套餐的 `httpRequestsAdaptiveGroups` 支持最长 31 天保留期；无需新增付费 binding，即可按需拉取近 N 天统计：

```bash
# 查看将发送的 GraphQL 查询结构（无需密钥）
npm run analytics:report -- --dry-run

# 拉取近 7 天真实线上统计（需提供带 Zone Analytics: Read 权限的 Token）
CLOUDFLARE_API_TOKEN="<token>" CLOUDFLARE_ZONE_ID="<zone_id>" npm run analytics:report -- --days=7
```

统计输出按以下口径读取。
1. `/metrics/*`（HTTP 204）：8 个生产事件计数与 `qa-*` 质检计数分离展示；
2. `direct_tool_clicks` 将正式工具点击按商家和入口拆开。它已计入第 1 项的 tool_click，不能重复加总。测试点击仅进入 QA。
3. `/go/*`（HTTP 302）仅为历史和兼容跳转。它可能与历史工具点击重合，单独看。
4. `/opportunities/*`（HTTP 200）列出访问量前 20 的具体渠道档案。

点击、平台成功归属订单、过退款期、佣金可提和银行入账分别核对。站内没有商家订单或用户级匹配数据。

## 外部页面访问统计（Cloudflare Web Analytics，可选）

- 环境变量：`NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN`（未配置或格式非法时零注入，避免误加载）。
- 启用后仅注入单一 `https://static.cloudflareinsights.com/beacon.min.js`，开启 SPA 路由追踪。
- 备用 Umami 变量（`NEXT_PUBLIC_UMAMI_SCRIPT_URL` + `NEXT_PUBLIC_UMAMI_WEBSITE_ID`）仅在 Cloudflare 未配置时生效，防双 Beacon 重复计数。

## 搜索引擎可发现性与 SEO 结构

- `/robots.txt`：允许抓取全站与 `/data/*.json`，拦截 `/go/`、`/metrics/`、`/version`。
- `/sitemap.xml`：根据 `SITE_URL` 动态生成首页、`/radar`、在跑/观望及有有效证据的避坑 AI 雷达详情页（不含已结束历史赛事）与已核对公开规则的真人机会详情页；`/cases` 仅在真实案例数 > 0 时收录，且空白期自带 `noindex, follow`；非 sitemap 详情页同样输出 `noindex, follow`。
- Google Search Console HTML 标签验证由 `GOOGLE_SITE_VERIFICATION` 注入。

## 内部内容复核（不公开展示）

```bash
npm run audit:fast:dry
npm run data:validate
npm run test:monitoring
```

巡检原始输出写入被 `.gitignore` 忽略的 `reports/weekly-review/` 与 `reports/monitoring/`，不打包进入客户端或部署对外接口。

### 机会入口与公开反馈

内容判断按[筛选与核实标准](docs/SCREENING.md)执行。联网检查只记录访问和变动信号。对照原任务、公告和结算条款判定影响，逐项记录受影响 ID、核对日期、直接依据、关键变化或维持原因。不要批量套用“页面动态变化”。报告只留在本机，入库的处置说明须可公开。


- `npm run review:dry-run` 预览本周队列。周检逐条覆盖当期全部展示档案，含普通机会和避坑。用 `npm run monitoring:weekly` 生成本次周检报告。
- `npm run review:full` 检查当前公开库的每个入口，和周检使用不同的历史目录。`npm run review:references` 按网址去重检查所有达到 L2 或附有补充资料的档案、条款与引文。X 公开帖另用只读通道核对。两份报告各自留在本机。抽样、轮换、全量辅助检查与链接去重报告均不能代替指定范围的周检。
- 遇到官网可读但任务入口失效时，分别记录两个网址的返回结果。检查是否有官方迁移说明和仍能使用的交易路径。拒绝访问、限流和超时都不会直接证明停运。
- 核对时先检查报告与清单的版本哈希、编号、数量和逐项状态。正文变动与受限地址都需要复读原文或替代证据，并分别记录判断。若修订了展示数据，须重新跑周检。按最后一轮快照逐项写入 `config/monitoring-review-decisions.json`。运行 `npm run data:validate` 和 `npm run monitoring:report -- --strict` 复验。已更新资料用 `source_updated`，复读后维持结论用 `source_rechecked`，并写明具体依据。更换数据或周检快照后，旧处置自动失效。候选状态仍需另行授权才能部署。
