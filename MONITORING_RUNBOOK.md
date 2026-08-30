# Opportunity Radar External Analytics Runbook

更新日期：`2026-08-30`

## 产品边界

网站不再提供公开“数据健康”页面，也不把内部机会复核包装成访客统计。

访问量、来源、访问页面、搜索表现等指标只通过外部统计服务获取。站内不新增数据库、用户画像或自建统计仪表盘。

## 外部访问统计

现有代码支持独立 Umami 站点：

- `NEXT_PUBLIC_UMAMI_SCRIPT_URL`
- `NEXT_PUBLIC_UMAMI_WEBSITE_ID`

两项缺一时统计脚本完全禁用。事件层只允许五种固定事件和白名单属性，不发送搜索词、邮箱、账号、Cookie 或完整来源 URL。

当前生产环境尚未配置统计变量；参考站的 Website ID 不得复用。Umami 免费账户已经达到独立站点额度，因此后续需要选择独立额度或外部替代服务。

## 外部搜索表现

Google Search Console 验证由 `GOOGLE_SITE_VERIFICATION` 控制。完成 URL-prefix 属性验证后提交：

`https://opportunity-coordinate.zitao4588.chatgpt.site/sitemap.xml`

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
5. 核对 `/monitoring` 返回 404。
6. 核对首页、详情页、robots 和 sitemap；sitemap 应为 370 个 URL。
