# 机会坐标外部统计与 SEO 规范

更新日期：`2026-12-02`

## 产品边界

网站不设公开“数据健康”页面，也不把内部链接巡检包装成访客流量监控；访客量、来源路径与 Core Web Vitals 仅通过外部无 Cookie 统计或搜索引擎控制台查看，站内不新增数据库或用户画像。

## 外部访问统计（Cloudflare Web Analytics）

- 环境变量：`NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN`（未配置或格式非法时零注入，避免误加载）。
- 启用后仅注入单一 `https://static.cloudflareinsights.com/beacon.min.js`，开启 SPA 路由追踪。
- 备用 Umami 变量（`NEXT_PUBLIC_UMAMI_SCRIPT_URL` + `NEXT_PUBLIC_UMAMI_WEBSITE_ID`）仅在 Cloudflare 未配置时生效，防双 Beacon 重复计数。

## 搜索引擎可发现性与 SEO 结构

- `/robots.txt`：允许抓取全站与 `/data/*.json`。
- `/sitemap.xml`：根据 `SITE_URL` 动态生成首页、`/radar`、在跑/观望及真实避坑 AI 雷达详情页（不含已结束历史赛事）与 A 级证据真人机会详情页；`/radar` 底部提供对应服务端索引以保证 2 跳内全量可抓取，所有历史 `/opportunities/<id>` 路由仍可直达。
- Google Search Console HTML 标签验证由 `GOOGLE_SITE_VERIFICATION` 注入。

## 内部内容复核（不公开展示）

```bash
npm run audit:fast:dry
npm run data:validate
npm run test:monitoring
```

巡检原始输出写入被 `.gitignore` 忽略的 `reports/weekly-review/` 与 `reports/monitoring/`，不打包进入客户端或部署对外接口。
