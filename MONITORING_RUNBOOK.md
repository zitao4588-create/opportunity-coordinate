# 机会坐标外部统计与 SEO 规范

更新日期：`2026-12-13`

## 产品边界

网站不设公开“数据健康”页面，也不把内部链接巡检包装成访客流量监控；访客量、来源路径与 Core Web Vitals 仅通过无 Cookie 边缘统计或搜索引擎控制台查看，站内不新增数据库或用户画像。

## 边缘行为计数（Cloudflare GraphQL + `/metrics/*` + `/go/*`）

- 站内交互事件（`opportunity_open`、`search_used`、`filter_apply`、`source_click`、`save_toggle`、`tab_switch`、`tool_click`、`correction_click`）以同源空 body `POST /metrics/<event>` 发出，返回 `204`；带 `#verify-events` 锚点的回归测试发送至 `/metrics/qa-<event>`，天然与生产数据隔离。
- 配套工具跳转统一经 `/go/<slug>` 返回 `302`（带 `Referrer-Policy: strict-origin-when-cross-origin` 与 `noindex, nofollow`）。
- Cloudflare Free 套餐的 `httpRequestsAdaptiveGroups` 支持最长 31 天保留期；无需新增付费 binding，即可按需拉取近 N 天统计：

```bash
# 查看将发送的 GraphQL 查询结构（无需密钥）
npm run analytics:report -- --dry-run

# 拉取近 7 天真实线上统计（需提供带 Zone Analytics: Read 权限的 Token）
CLOUDFLARE_API_TOKEN="<token>" CLOUDFLARE_ZONE_ID="<zone_id>" npm run analytics:report -- --days=7
```

统计输出分为三部分：
1. `/metrics/*`（HTTP 204）：8 个生产事件计数与 `qa-*` 质检计数分离展示；
2. `/go/*`（HTTP 302）：按工具 `slug` 聚合点击量与返佣/官方跳转分布；
3. `/opportunities/*`（HTTP 200）：访问量前 20 的具体渠道档案。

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
