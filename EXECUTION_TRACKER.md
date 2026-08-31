# Opportunity Radar Execution Tracker

计划版本：`v1.1`

冻结日期：`2026-08-30`

执行方式：当前主线程顺序执行，不启动子代理

核心阶段进度：`100%`

外部统计与搜索扩展进度：`100%`

当前阶段：`E1–E5 已全部完成`

## 目标

把当前 369 条正式核验机会与 261 条观察项升级为可决策、可按需加载、可追踪时效、可预览部署并可周期复核的网站。

## 已确认基线

- 原有正式机会：136 条。
- 本轮新增正式机会：233 条，其中 A 级 18 条、B 级 215 条。
- 正式库合计：369 条；来源中 28 条重复项已在导入前排除。
- 观察区：261 条，其中真人国内 3 条、真人国外 258 条、Agent 两象限均为 0 条。
- 当前视觉基线已经通过 `1440 x 1024` 与 `390 x 843` 浏览器验收。
- 优化前业务页面分包约 654 KB，生产构建存在超过 500 KB 的非阻断警告。
- 优化后业务页面 chunk 为 91,721 bytes，未再出现单页 500 KB 警告。
- 当前生产版本为 Sites `v9`，commit `acd6df38904d16541c16699ed76f5bd01015d3df`，访问范围为公开。
- Cloudflare 与 Search Console 配置均已保存并部署；Git 仍无持久 remote。

## 进度口径

状态只使用：`未开始`、`进行中`、`待验收`、`完成`、`阻断`。

只有同时满足以下条件，阶段权重才计入总进度：

1. 阶段交付物已经写入工作区。
2. 数据约束、Lint、构建或浏览器验证按阶段要求实际运行。
3. 验收证据和剩余风险已经记录在本文件。
4. 没有把“代码写完”或“命令启动”误报为完成。

## 阶段看板

| 阶段 | 权重 | 状态 | 交付物 | 验收门 |
|---|---:|---|---|---|
| P0 基线与进度管控 | 5% | 完成 | 本跟踪文档、数据与构建基线 | 文档与真实工作区一致 |
| P1 决策型筛选 | 20% | 完成 | 规范化字段、筛选器、URL 状态 | 组合筛选准确、刷新可恢复、移动端可用 |
| P2 Top 10 榜单 | 15% | 完成 | 透明评分、Top 10 卡片与行动建议 | 10 条均有评分拆解和官方证据 |
| P3 性能优化 | 20% | 完成 | 按需 JSON、分页、加载/错误状态 | 页面分包低于 350 KB，不再触发 500 KB 页面警告 |
| P4 时效机制 | 15% | 完成 | 新鲜度、到期筛选、复核报告 | 630 条均有日期与状态；读取失败不等于关闭 |
| P5 预览与正式部署 | 15% | 完成 | 本地测试地址、发布手册、回滚记录 | v5 已部署并公开访问 |
| P6 周期复核 | 10% | 完成 | 只读复核脚本、dry-run、周期任务 | dry-run、联网烟雾测试与周期任务均通过 |

## 公开监控扩展看板

扩展进度独立于已完成的 P0–P6 核心阶段；只有状态为“完成”的权重才计入 60%。

| 阶段 | 权重 | 状态 | 交付物 | 验收门 |
|---|---:|---|---|---|
| E1 搜索可发现性 | 25% | 完成 | robots、sitemap、369 个详情页 | 生产 sitemap 为 370 个 URL |
| E2 内部内容审查 | 30% | 完成 | 184 条复核、4 条人工处置、candidate 周报 | 仅生成内部报告，不提供公开数据健康页 |
| E3 Search Console | 15% | 完成 | URL-prefix 属性、HTML 标签验证、sitemap 提交 | 所有权已核实；sitemap 状态成功并发现 370 个页面 |
| E4 独立访客分析 | 15% | 完成 | Cloudflare beacon、域名专属标识、外部统计控制台 | Sites v9 保留单 beacon；首批访问、页面浏览和 Web Vitals 已出现 |
| E5 发布与线上验收 | 15% | 完成 | 精确 commit、Sites v9、生产 postflight | 验证标签与 Cloudflare 单 beacon 并存，访问范围保持公开 |

## 冻结的产品决策

- Top 10 默认面向中国大陆个人或小团队，假设具备 AI、自动化、开发或内容能力。
- 不猜测缺失字段；无法确认的属性显示为“未说明”或“需核验”。
- Top 10 评分维度：证据 25、当前供应 20、中国可执行性 15、收益清晰度 15、前置成本 10、AI/自动化匹配 10、风险透明度 5。
- 正式库与观察区保持不同数据模型、筛选条件和视觉语义。
- 页面数据按“证据层 × 象限”加载；每页默认 30 条。
- 新鲜度阈值：30 天内“新鲜”、31–60 天“待复核”、超过 60 天“已陈旧”；读取失败单独记录。
- 周期复核默认每周一 09:00（Asia/Shanghai）：每周覆盖 Top 10、18 条精选、变化/到期项，并轮换约四分之一其余正式库与观察项，四周完成全覆盖。

## 权限门

| Gate | 动作 | 当前授权 |
|---|---|---|
| G1 | 本地代码、数据、测试和文档修改 | 已授权 |
| G2 | commit | 已完成：生产 v9 使用 `acd6df38904d16541c16699ed76f5bd01015d3df` |
| G3 | push | 已完成：Sites 绑定仓库 `main` |
| G4 | 保存 Sites 新版本 | 已完成：v9，绑定同一 commit |
| G5 | 正式发布或覆盖现有站点 | 已完成：v9 已部署到现有正式地址，公开访问 |
| G6 | 激活周期自动化 | 已激活：`automation-2`，每周一 09:00（本地时区） |

## 范围外

- 不新增账号、认证、数据库、支付或用户画像系统。
- 不自动申请、注册、投标、提交、发送消息或处理付款。
- 不导入 Cookie、不绕过验证码或安全拦截。
- 不把本轮工作扩展成无界新资源抓取；新发现先进入候选报告。
- 不删除或覆盖用户现有未提交改动。

## 阶段日志

### 2026-08-30 — P0 开始

- 已获得“六项全部实施，先落成文档”的确认。
- 已复核当前未提交网站改动、OpenAI Sites 项目配置和 654 KB 页面分包基线。
- 验收证据：正式库 `369`、观察区 `261`；当前页面分包 `669798` bytes；`git diff --check` 通过。
- P0 已完成并计入 5%。
- 下一步：完成可重复的数据目录构建，作为 P1–P4 共用基础。
- 阻断：无。

### 2026-08-30 — P1 至 P4 验收

- P1：新增机会类型、收益方式、中国适配、费用、自动化和新鲜度字段；组合筛选与 URL 状态恢复通过真实浏览器测试。
- P2：18 条精选使用 100 分透明评分，Top 10 排名为 1–10；详情页展示 7 个维度的逐项得分与官方证据。
- P3：数据改为“证据层 × 象限”静态 JSON 按需加载，每页 30 条；生产构建通过，业务页面 chunk 从 669,798 bytes 降至 91,721 bytes。
- P4：369 条正式库与 261 条观察项，共 630 个唯一记录，均有核验日期与新鲜度；2026-08-30 快照全部为“新鲜”。
- 浏览器证据：Top 10 为 10 条；中国可参与筛选后 15 条且刷新恢复；真人国外第 2 页为 31–60 / 269；跨分页搜索 Toptal 命中 1 条；观察区原因筛选命中 1 条；手机端无横向溢出；控制台无 warning/error。
- P1–P4 完成并累计计入 75%。

### 2026-08-30 — P5 发布准备

- 只读核对 Sites 项目：`active`，正式 URL 为 `https://opportunity-coordinate.zitao4588.chatgpt.site`，最新保存版本 v3，访问模式 custom，owner-only 条件复核通过。
- Sites 的任何部署 URL 都是生产 URL，当前没有 preview URL；因此不把部署包装成无影响预览。
- 已写入 `DEPLOYMENT_RUNBOOK.md`，保留 v1–v3 回滚来源。
- 当前未 commit、未 push、未保存新版本、未部署；Git 无 remote。

### 2026-08-30 — P6 首次 dry-run

- `npm run review:dry-run`：覆盖总体 630 条，本周稳定哈希轮换组为 4/4，队列 184 条；没有网络请求。
- `npm run review:smoke`：联网只读测试 5 条，3 条可达、2 条访问受限；无登录、Cookie、申请、提交或部署。
- 读取失败与访问受限均不会自动修改机会开放状态。
- 已激活周期任务 `automation-2`：每周一 09:00（本地时区），绑定当前任务。
- P6 完成并累计计入 10%；总进度更新为 85%。

### 2026-08-30 — G2 至 G5 授权

- 用户已明确授权：提交当前网站改动、推送精确 commit、保存 Sites 新版本，并部署到现有正式地址。
- 正式目标：`https://opportunity-coordinate.zitao4588.chatgpt.site`。
- 后续已按用户要求改为公开访问；当前扩展部署保持公开策略，不再使用 owner-only 口径。

### 2026-08-30 — 公开监控扩展发布候选

- 已新增 `robots.txt`、`sitemap.xml` 和 369 个可索引正式机会详情页。
- 已完成 184 条本周队列：149 可达、7 访问受限、25 读取失败、2 页面缺失、1 限流。
- 已人工处置 Crypto Jobs List、Echoing Green Fellowship、Javascript Works 与昌吉州 AI 智能体大赛四条关键变化；发布门从 `needs_review` 转为 `candidate`。
- Top 10 已按修正后的状态自动重算；已关闭/失效条目不再进入榜单。
- 周期任务 `automation-2` 已更新为“只生成候选、等待人工确认”，不会自动提交或部署。
- Search Console 因内置浏览器连接失败且 Chrome 扩展未连接而阻断；访客分析因独立 Umami 额度不足而阻断。
- 已提交并推送 commit `62ef50fc7a12fd96a6a2ba879e9784edcb3ac66b`，保存 Sites v6 并成功部署。
- 线上 postflight：首页、监控页、`HC-001`、`AUD-HG-005`、robots 和 sitemap 均为 HTTP 200；sitemap 为 371 个 URL；访问策略仍为 public。
- 当前剩余动作：用户连接已登录浏览器后完成 Search Console；确认独立访客统计方案后再创建站点或凭据。

### 2026-08-30 — 移除公开数据健康页

- 用户明确不需要自建数据健康页面，访问量、来源和页面表现只使用外部统计接口。
- 删除范围冻结为：公开 `/monitoring` 路由、首页/详情页入口、sitemap 条目与公开监控 JSON。
- 内部每周机会复核继续作为内容维护工具，报告不公开，不等同于访问量统计。
- E1 在发布前暂回“待验收”，并以 `/monitoring` 404 和 sitemap 370 条作为验收门。
- 已提交并推送 commit `08f196410374c68adf114058284f8837999df047`，保存 Sites v7 并成功部署。
- 线上结果：主站、详情页、robots、sitemap 为 HTTP 200；`/monitoring` 与原公开监控 JSON 为 HTTP 404；sitemap 为 370 个 URL；访问策略仍为 public。
- 自动化已更名为“机会坐标每周内容复核与发布候选”，并明确禁止创建公开数据健康页或站内访问统计仪表盘。

### 2026-08-31 — Cloudflare Web Analytics 代码候选

- 用户确认采用 Cloudflare，仅使用外部统计服务；不恢复公开数据健康页或站内统计接口。
- 新增 Cloudflare Web Analytics 环境变量、单 beacon 注入和 SPA 路由统计；Cloudflare 与 Umami 同时存在时只启用 Cloudflare。
- `npm run test:monitoring`：7/7；`npm run lint`：通过；生产构建：通过。
- 本机生产 HTTP 检查：HTTP 200；实际 Cloudflare script 标签 1 个；`data-cf-beacon` 与 SPA 配置存在；Umami 未加载。
- Wrangler 4.92.0 可用但未登录；首次官方 OAuth 等待超时，未创建站点或凭据。
- Chrome、Codex 扩展和 Native Messaging 配置均存在且启用，但当次浏览器扩展会话未连接；当前阻断为完成一次 Cloudflare 网页登录并复制目标域名的 JS snippet。
- 尚未 commit、push、保存 Sites 新版本或部署；生产保持 v7。

### 2026-08-31 — Cloudflare Web Analytics 账号接入

- Chrome 登录态已确认，用户在最终提交前确认创建；Cloudflare Web Analytics 站点已精确绑定 `opportunity-coordinate.zitao4588.chatgpt.site`。
- 域名专属 beacon 标识已保存为 Sites 生产环境变量修订号 1，并按不回显方式管理；未创建 Analytics Read API token。
- 无真实标识的生产构建通过；使用测试标识进行运行时注入检查：HTTP 200、Cloudflare script 标签 1 个、SPA 模式存在、Umami 未加载。
- `npm run test:monitoring`：7/7；`npm run lint`：通过。
- 当前待完成：精确 commit、push、保存 Sites 新版本、公开部署和线上入站检查；生产在部署前仍为 v7。

### 2026-08-31 — Cloudflare Web Analytics 公开部署

- 精确提交并推送 commit `86215e233ce9127f891d287c0e1c0ba0406f658c`；保存 Sites v8 并成功部署到现有公开地址。
- Sites postflight：最新版本 8、访问范围 public、环境变量修订号 1、Cloudflare 环境值读取时为脱敏状态。
- 线上 postflight：首页 HTTP 200、`/monitoring` HTTP 404、sitemap HTTP 200 且为 370 个 URL。
- 线上统计脚本：Cloudflare script 标签 1 个、token 形状有效、SPA 模式开启、Umami 未加载。
- Cloudflare 控制台过去 24 小时已显示访问 2、页面浏览 10 和 Core Web Vitals；首批数字包含上线验收访问，不作为自然流量基线。
- E4 已完成；外部统计与搜索扩展完成权重从 70% 更新为 85%，剩余 E3 Search Console 仍需单独处理。

### 2026-09-01 — Google Search Console 验证与 sitemap 提交

- 只读核对确认账号原有属性仅覆盖 `opensource-commercial-radar.zitao4588.chatgpt.site`，不覆盖“机会坐标”。
- 新增 URL-prefix 属性 `https://opportunity-coordinate.zitao4588.chatgpt.site/`，通过首页 HTML 标签完成所有权验证。
- 验证值以 Sites secret 保存；生产环境变量修订号更新为 2，未在文档、日志或源码中记录真实值。
- `npm run test:monitoring`：7/7；`npm run lint`：通过；固定参考日期的完整生产构建：通过；工作区构建后保持干净。
- 精确 commit `acd6df38904d16541c16699ed76f5bd01015d3df` 已推送，保存 Sites v9 并成功公开部署。
- 线上确认验证 meta 标签 1 个且与 Search Console 匹配；Cloudflare beacon 仍为 1 个、SPA 模式开启、Umami 未加载。
- `/sitemap.xml` 已提交；Search Console 状态为“成功”，发现 370 个页面。
- E3 完成；外部统计与搜索扩展进度由 85% 更新为 100%，E1–E5 全部完成。

## 固定进度汇报格式

```text
总进度：<已验收权重>%
当前阶段：<阶段>
已完成：<阶段列表>
待验收：<阶段或无>
阻断：<阻断或无>
最新证据：<数据、命令、截图或公开 URL>
下一步：<唯一动作>
需要确认：<权限门或无>
```
