# Opportunity Radar Deployment Runbook

更新日期：`2026-09-01`

## 当前线上基线

- Sites 项目：`appgprj_6a8b431c94a48191a9426604e0e04e5f`
- 名称：`机会坐标`
- 正式地址：`https://opportunity-coordinate.zitao4588.chatgpt.site`
- 当前生产版本：`v9`
- 当前生产 commit：`acd6df38904d16541c16699ed76f5bd01015d3df`
- 当前访问范围：公开。
- OpenAI Sites 没有独立无影响预览 URL；部署动作会改变正式地址。

## Sites v6 历史发布结果（已撤销）

- 新增 369 个可索引机会详情页、`robots.txt`、`sitemap.xml`。
- 数据健康页扩展为三路监控来源状态面板。
- 完成本周 184 条队列复核、四条人工处置和发布候选报告。
- 发布门：`candidate`；已精确提交、推送、保存为 Sites v6 并成功部署。
- 线上 postflight：首页、监控页、两条详情页、robots 和 sitemap 均为 HTTP 200；sitemap 共 371 个 URL。

## 数据健康页移除结果

- 已按用户最新决定移除公开 `/monitoring` 数据健康页、首页入口及详情页入口。
- 删除公开 `public/data/monitoring` 快照；内部内容复核报告继续保留在忽略目录。
- sitemap 已移除监控页，数量从 371 调整为 370。
- 外部访问统计与 Search Console 接入代码保留；当前生产已由后续 v8/v9 发布分别启用 Cloudflare 和 Search Console。
- 线上 postflight：主站、详情页、robots、sitemap 均为 HTTP 200；`/monitoring` 与原公开监控 JSON 均为 404；访问范围仍为 public。

## 发布步骤

1. 运行 `npm run data:validate && npm run test:monitoring && npm run lint && npm run build && npm run monitoring:report`。
2. 确认 `release_gate.state` 为 `candidate`，并检查 `git diff --check`、`git status --short` 与敏感信息。
3. 创建一个精确候选 commit，记录 SHA。
4. 用 Sites 提供的短期仓库凭据推送该 commit；凭据不写入 remote、配置、命令输出或日志。
5. 用同一 commit 的成功构建归档保存 Sites 新版本；保存版本不等于部署。
6. 将该版本部署到现有正式地址，保持公开访问策略不变。
7. 轮询部署到 `succeeded`，再核对首页、详情页、robots、sitemap 与响应状态，并确认 `/monitoring` 保持 404。

## 回滚

当前已知生产回滚基线：

- `v9`：commit `acd6df38904d16541c16699ed76f5bd01015d3df`
- `v8`：commit `86215e233ce9127f891d287c0e1c0ba0406f658c`
- `v7`：commit `08f196410374c68adf114058284f8837999df047`
- `v6`：commit `62ef50fc7a12fd96a6a2ba879e9784edcb3ac66b`
- `v5`：commit `05a78d0424d69e8bc5c83b5ca7881dfa24e99e91`
- 更早版本保留在 Sites 版本历史中，回滚前必须重新只读列出精确版本 ID。

回滚也是生产部署，必须先确认目标版本；不得用本地 `reset`、`clean` 或覆盖 dirty worktree 代替 Sites 回滚。

## 未纳入本次自动动作

- 不删除旧 Umami 站点，不购买额度，不混用站点 ID。
- 不创建 Search Console API/OAuth 凭据或 Cloudflare Analytics Read API token；Search Console 仅使用 URL-prefix 网页验证。
- 不让每周任务自动 commit、push、保存版本或部署。

## Cloudflare Web Analytics 发布结果

- 已新增 `NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN`，变量为空时零注入。
- Cloudflare 优先于备用 Umami，防止双 beacon 重复计数。
- Cloudflare Web Analytics 站点已创建并精确绑定 `opportunity-coordinate.zitao4588.chatgpt.site`；未创建 Analytics Read API token。
- 域名专属 beacon 标识已保存为 Sites 生产环境变量修订号 1，读取时不回显真实值。
- 单元测试 7/7、lint、完整生产构建和本机运行时 HTTP 检查均通过；实际 script 标签为 1 个，SPA 模式已启用，Umami 未加载。
- 已提交并推送 commit `86215e233ce9127f891d287c0e1c0ba0406f658c`，保存 Sites v8 并成功公开部署；环境变量修订号 1 已绑定到该部署。
- 线上 postflight：首页 HTTP 200、`/monitoring` HTTP 404、sitemap HTTP 200 且包含 370 个 URL；Cloudflare script 标签 1 个、token 形状有效、SPA 模式开启、Umami 未加载。
- Cloudflare 控制台已打开并保留；过去 24 小时已出现访问 2、页面浏览 10 和 Core Web Vitals，证明采集链路生效。首批数字包含上线验收访问，不作为自然流量基线。

## Google Search Console 发布结果

- 新增 URL-prefix 属性 `https://opportunity-coordinate.zitao4588.chatgpt.site/`；原有另一个网站属性保持不变。
- 所有权验证值以 Sites secret 保存；环境变量修订号从 1 更新为 2，不回显真实值。
- 精确 commit `acd6df38904d16541c16699ed76f5bd01015d3df` 已推送，保存 Sites v9 并成功部署到现有公开地址。
- Search Console 已通过 HTML 标签确认所有权；线上验证标签为 1 个且与账号要求匹配。
- `https://opportunity-coordinate.zitao4588.chatgpt.site/sitemap.xml` 已成功提交，并发现 370 个页面。
- Cloudflare beacon 仍为 1 个、SPA 模式开启、Umami 未加载；未恢复公开数据健康页或站内统计接口。
