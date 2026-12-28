# 机会坐标部署运维手册（Cloudflare Workers + GitHub Actions）

更新日期：`2026-12-12`

## 架构概览

本项目基于 `Next.js App Router`（经 `vinext` + `@cloudflare/vite-plugin` 编译），执行 `npm run build` 后直接产出原生 **Cloudflare Workers + Static Assets** 部署包（`dist/server/wrangler.json`，Worker 名称 `jihui`），完整支持 `/`、`/radar`、`/cases`、`/opportunities/[id]`、`/go/[slug]`、`/metrics/[event]`、`/version`、`/robots.txt` 与动态 `/sitemap.xml`。

已移除旧版第三方站点托管插件与临时配置文件，全站源码、分层自动巡检与线上发布统一由 **GitHub Actions + Cloudflare Workers** 驱动。

---

## 自动更新与分层巡检（GitHub Actions）

工作流位于 `.github/workflows/scheduled-audit.yml` 与 `.github/workflows/deploy-cloudflare.yml`：

- **高频脉冲层（`npm run audit:fast`）**：每周一、周四 `09:00 (Asia/Shanghai)` 巡检在跑及观察中 AI 渠道（`S1 + S2 + S3 + pending_review`）。
- **中频主库层（`npm run audit:weekly`）**：每周一 `09:00 (Asia/Shanghai)` 覆蓋 `fast` 队列 + 国内真人全量 + 核心精选 + `1/4` 海外真人四週哈希轮换。
- **低频全量层（`npm run audit:monthly`）** 每月 1 日 `10:00 (Asia/Shanghai)` 对正式库与待核实线索做完整只读核验，数量以当期构建清单为准。

### 安全护栏、PR/Issue 分流与版本锁

1. 纯读取异常占比 `> 35%`、反爬与读取异常合计占比 `> 85%`（`total >= 5`）、全部核心规则页均不可读（`policy_total >= 2`）、超出 12 分钟网络硬预算、或 `verified_online === 0` 时直接阻断，不改写任何覆盖层、不发布；反爬与异常合计或规则页不可读占比 `> 60%` 时转人工审批。
2. `403 / 429 / 451` 反爬拦截与超时条目绝不覆盖原有 `access_checked_at` 或 `policy_checked_at` 日期；未获人工确认的跨主域跳转记录为 `access_result: "redirected"`，绝不误赋 `verified_online`。
3. 以下首次异动均在路由阶段转人工审批（按 `tier` 复用单一待审分支 `auto-audit/<tier>` 避免 PR 堆积；若无数据改动但有告警信号则自动创建或追加评论至固定告警 Issue）：任意 `S1` 渠道非在线/规则页不可读、新发现失效/首次停服公告、原关闭/巡检失效渠道重新响应（合入恢复 PR 时自动清理历史遗留关闭字段）、未确认跨主域跳转、核心 `policy_url` 规则页异常或正文哈希变化、在榜 `S1` 满 23–30 天到期预警，以及重建后 `Top 10` 或 `S1` 数量减少/由有变零。
4. `deploy-cloudflare.yml` 在日常 `push` 与手动触发时强制锁定仓库已提交 `public/data/manifest.json` 的 `reference_date` 与 `data_version`，断言构建零漂移；部署前记录当前线上 Worker Version ID，部署后同时回读线上 `/data/manifest.json` 与 Worker 动态接口 `/version` 核对 `release_sha`、`data_version`、`content_hash` 三一致；部署或在线校验失败且活跃版本已变更时，自动精准回滚至部署前 Version ID 并二次核验。
5. 仓库权限前提：建议开启 `main` 分支保护（阻止未经审批直接强推空榜），并在 `Settings -> Actions -> General -> Workflow permissions` 开启 `Allow GitHub Actions to create and approve pull requests`。

---

## GitHub Secrets 与 Variables 配置

在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 中配置：

- **Secrets**：
  - `CLOUDFLARE_API_TOKEN`（`Edit Cloudflare Workers` 权限）
  - `CLOUDFLARE_ACCOUNT_ID`（32 位 Cloudflare Account ID）
  - `GOOGLE_SITE_VERIFICATION`（可选，Search Console HTML 验证标记）
- **Variables**：
  - `NEXT_PUBLIC_SITE_URL`（正式访问域名，用于 canonical、`og` 与 `sitemap.xml`）
  - `NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN`（可选，Cloudflare Web Analytics Beacon Token）

---

## 工具购买和申请入口

- 购买链接由 `app/data/outbound-tools.json` 配置，按 `lib/outbound-tools.mjs` 中的商家域名、路径和参数核对。首页工具、精选展开和详情使用同一组件 `ToolLink`。打开商家原始链接，不附加站内参数。历史 `/go/<slug>` 仅作兼容，返回 302 或 404，不缓存。
- 阿里云、腾讯云和 Fiverr Marketplace 使用现有推广链接。Apify 的推广申请页和工具销售档案只保留公开资料。新商家须先确认批准与链接来源，再将明确的目标格式加入校验。购买入口保留原始参数与 rel=sponsored。工具列表不展示广告徽章。公开部署前核对商家披露条款和广告识别要求，申请或查规则不得混入购买链接。
- 失效时将对应 `is_affiliate` 设为 false、`affiliate_url` 设为 null 并同步调整测试。校验不通过时回退普通官网并取消推广标记。测试只检查页面链接和参数、同源的 QA 计数，不能用自购、自动点击或真实交易验证返佣。

---

## 手动本地校验与部署命令

```bash
REF_DATE="$(node -p "require('./public/data/manifest.json').reference_date")"
CUR_SHA="$(git rev-parse HEAD)"
OPPORTUNITY_REFERENCE_DATE="$REF_DATE" npm run data:build
npm run data:validate
npm run test:monitoring
npm run lint
OPPORTUNITY_REFERENCE_DATE="$REF_DATE" RELEASE_SHA="$CUR_SHA" NEXT_PUBLIC_SITE_URL=https://jihui.fyi npm run build
npx wrangler deploy --config dist/server/wrangler.json
RELEASE_SHA="$CUR_SHA" CHECKOUT_SHA="$CUR_SHA" MAIN_SHA="$CUR_SHA" node scripts/verify-release.mjs --online
```
