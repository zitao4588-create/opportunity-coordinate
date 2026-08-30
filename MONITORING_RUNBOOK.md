# Opportunity Radar Monitoring Runbook

更新日期：`2026-08-30`

## 监控范围

监控分成四条相互独立的线，不能用其中一条冒充另一条：

1. **数据健康**：630 条公开记录的时效、证据结构和每周只读可达性。
2. **搜索发现**：`robots.txt`、`sitemap.xml`、公开详情页及 Google Search Console。
3. **访客分析**：匿名页面与固定白名单事件；不得混用其他产品的站点 ID。
4. **发布闭环**：待审报告 → 人工处置 → 发布候选 → 人工确认 → Git / Sites 发布。

## 数据健康与公开页面

- 公开路由：`/monitoring`
- 发布快照：`public/data/monitoring/latest.json`
- 人工处置记录：`config/monitoring-review-decisions.json`
- 本地周报：`reports/monitoring/latest.json` 与 `latest.md`，默认不提交。
- 页面展示的是已发布快照，不是实时连接。
- 读取失败、403、429 或 404 只进入复核状态，不自动修改机会的开放/关闭判断。

每周执行：

```bash
npm run monitoring:weekly
```

命令顺序为：公开页面只读复核 → 隐私监控测试 → Lint → 数据重建与校验 → 生产构建 → 周报。

发布门只有三种状态：

- `blocked`：没有可用联网复核结果。
- `needs_review`：页面缺失或内容变化尚未有人工作出处置记录。
- `candidate`：关键变化已经处置，可形成发布候选；仍不自动 commit、push、保存 Sites 版本或部署。

访问限制、限流和瞬时读取失败属于覆盖局限，必须在周报和公开页披露，但本身不等于业务状态变化。

## 搜索发现

站点提供：

- `/robots.txt`：允许公开页面，阻止内部 JSON 数据目录。
- `/sitemap.xml`：首页、数据健康页和 369 个正式机会详情页。
- `/opportunities/<id>`：可索引详情页，区分已核实事实、本站判断、行动清单与公开证据。
- canonical、OpenGraph、Twitter 元数据和详情页 `WebPage` 结构化数据。

Google Search Console 验证由 `GOOGLE_SITE_VERIFICATION` 控制。当前尚未创建/验证站点属性；必须在已登录且可用的用户浏览器中完成 URL-prefix 属性与 HTML 标签验证。验证后提交：

`https://opportunity-coordinate.zitao4588.chatgpt.site/sitemap.xml`

## 隐私访客分析

现有代码支持独立 Umami 站点：

- `NEXT_PUBLIC_UMAMI_SCRIPT_URL`
- `NEXT_PUBLIC_UMAMI_WEBSITE_ID`

两项缺一时脚本完全禁用。事件层只允许五种固定事件和白名单属性，不发送搜索词、邮箱、账号、Cookie、IP 地址或完整来源 URL。

当前 Umami 免费账户已经达到独立站点额度，因此不复用参考站 Website ID，也不删除旧站点。Cloudflare Web Analytics 是优先替代候选；创建独立站点、持久凭据或修改生产环境变量前需要另行确认。

## 本轮人工处置

本轮 184 条队列中，149 条可达；7 条访问受限、25 条读取失败、2 条页面缺失、1 条限流。四个关键变化均已核对并写入源数据：

- Crypto Jobs List：仍活跃，动态职位计数更新。
- Echoing Green Fellowship：2026 申请已关闭。
- Javascript Works：原入口失效，降为 `unclear / B / watch`。
- 昌吉州 AI 智能体大赛：改用可读的官方 HTTPS 证据地址，赛事仍为已结束。

## 发布前验收

1. `npm run data:validate`
2. `npm run test:monitoring`
3. `npm run lint`
4. `npm run build`
5. `npm run monitoring:report`，确认 `release_gate.state` 为 `candidate`。
6. 核对 `/monitoring`、任一 `/opportunities/<id>`、`/robots.txt`、`/sitemap.xml`。
7. 分别核对 Git commit、Sites 保存版本、生产部署结果与公开访问策略。
