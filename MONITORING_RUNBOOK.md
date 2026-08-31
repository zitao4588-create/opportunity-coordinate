# Opportunity Radar External Analytics Runbook

更新日期：`2026-09-01`

## 产品边界

网站不再提供公开“数据健康”页面，也不把内部机会复核包装成访客统计。

访问量、来源、访问页面、搜索表现等指标只通过外部统计服务获取。站内不新增数据库、用户画像或自建统计仪表盘。

## 外部访问统计：Cloudflare Web Analytics

生产方案已确定为 Cloudflare Web Analytics，使用非代理站点的手动 beacon：

- `NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN`

变量为空或格式异常时不注入脚本；配置成功时只加载一个
`https://static.cloudflareinsights.com/beacon.min.js`，并启用 SPA 路由统计。
Cloudflare 与 Umami 同时配置时以 Cloudflare 为准，避免重复计数。

可在 Cloudflare 外部控制台查看：访问次数、页面浏览量、来源、页面路径、国家、设备、浏览器和 Core Web Vitals。Cloudflare Web Analytics 不支持自定义事件，因此站内搜索、筛选、收藏和来源点击不会被 Cloudflare 记录为事件漏斗。

旧 Umami 代码仅作为未启用的备用方案：

- `NEXT_PUBLIC_UMAMI_SCRIPT_URL`
- `NEXT_PUBLIC_UMAMI_WEBSITE_ID`

两项缺一时 Umami 完全禁用。事件层只允许五种固定事件和白名单属性，不发送搜索词、邮箱、账号、Cookie 或完整来源 URL。

Cloudflare Analytics 站点已精确绑定 `opportunity-coordinate.zitao4588.chatgpt.site`，域名专属 beacon 标识已作为 Sites 生产环境变量保存（不回显真实值）。Sites v9 已公开部署；线上 HTML 确认只加载一个 Cloudflare beacon、开启 SPA 模式且未加载 Umami。过去 24 小时已出现访问 2、页面浏览 10 和 Core Web Vitals，证明采集链路生效；首批数字包含上线验收访问，不作为自然流量基线。

Cloudflare 使用无 Cookie 的 RUM beacon，不在本站新增数据库、统计 API 或公开仪表盘。若后续需要程序化拉取聚合数据，必须另行创建最小权限的 Analytics Read API token，并先通过 Cloudflare GraphQL schema 核对本账号可用数据集；该 API token 不属于本次 beacon 接入范围。

## 外部搜索表现

Google Search Console 验证由 `GOOGLE_SITE_VERIFICATION` 控制。URL-prefix 属性已于 2026-09-01 通过首页 HTML 标签完成所有权验证，验证值作为 Sites secret 保存，环境变量修订号为 2。

已提交：

`https://opportunity-coordinate.zitao4588.chatgpt.site/sitemap.xml`

Search Console 已返回“成功”，并发现 370 个页面。新属性的搜索表现与索引报告仍需等待 Google 后续处理，不把“数据正在处理中”误报为异常。

公开 SEO 结构保留：

- `/robots.txt`
- `/sitemap.xml`：首页和 369 个正式机会详情页，共 370 个 URL。
- `/opportunities/<id>`：可索引详情页。
- canonical、OpenGraph、Twitter 元数据和详情页结构化数据。

## 内部内容复核（不对访客展示）

每周机会可达性检查只是内容维护流程，不是访问量监控：

```bash
npm run monitoring:weekly
```

结果仅写入被 Git 忽略的 `reports/monitoring/`，不会生成公开页面或 `public/data/monitoring` 接口。读取失败不会自动修改机会开放状态，也不会自动提交或部署。

## 发布前验收

1. `npm run data:validate`
2. `npm run test:monitoring`
3. `npm run lint`
4. `npm run build`
5. 确认页面 HTML 只有一个 Cloudflare beacon，且未同时加载 Umami。
6. 核对 `/monitoring` 返回 404。
7. 核对首页、详情页、robots 和 sitemap；sitemap 应为 370 个 URL。
8. 首次真实访问后在 Cloudflare 控制台等待数据处理，再核对访问量与页面路径；脚本存在不等于统计数据已经入库。
