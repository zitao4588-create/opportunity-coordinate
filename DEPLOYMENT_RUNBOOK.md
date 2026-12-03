# 机会坐标部署运维手册（Cloudflare Workers + GitHub Actions）

更新日期：`2026-12-02`

## 架构概览

本项目基于 `Next.js App Router`（经 `vinext` + `@cloudflare/vite-plugin` 编译），执行 `npm run build` 后直接产出原生 **Cloudflare Workers + Static Assets** 部署包（`dist/server/wrangler.json`，Worker 名称 `jihui`），完整支持 `/`、`/radar`、`/opportunities/[id]`、`/robots.txt` 与动态 `/sitemap.xml`。

已移除旧版第三方站点托管插件与临时配置文件，全站源码、分层自动巡检与线上发布统一由 **GitHub Actions + Cloudflare Workers** 驱动。

---

## 自动更新与分层巡检（GitHub Actions）

工作流位于 `.github/workflows/scheduled-audit.yml` 与 `.github/workflows/deploy-cloudflare.yml`：

- **高频脉冲层（`npm run audit:fast`）**：每周一、周四 `09:00 (Asia/Shanghai)` 巡检在跑及观察中 AI 渠道（`S1 + S2 + S3 + pending_review`）。
- **中频主库层（`npm run audit:weekly`）**：每周一 `09:00 (Asia/Shanghai)` 覆蓋 `fast` 队列 + 国内真人全量 + 核心精选 + `1/4` 海外真人四週哈希轮换。
- **低频全量层（`npm run audit:monthly`）**：每月 1 日 `10:00 (Asia/Shanghai)` 对正式库 `385` 条与观察库 `261` 条做完整只读核验。

### 安全护栏与 PR 分流

1. 读取异常占比 `> 35%` 或 `verified_online === 0` 时直接阻断，不改写任何覆盖层、不发布。
2. `403 / 429` 人机拦截与超时条目绝不覆盖原有 `last_checked` 日期。
3. 任意 `S1` 核心渠道非在线、单批新失效超过 `10` 条、或原 `closed` 条目重新响应时，Actions 自动开启待审批 PR，等待人工合并后再部署；仅常规安全日期刷新与少量明确死链自动提交至 `main` 并触发部署。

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

## 合规工具跳转与返佣热切换（`/go/[slug]`）

- 配置文件位于 `app/data/outbound-tools.json`（由 `lib/outbound-tools.mjs` 读取，`app/go/[slug]/route.ts` 以 `302` + `Cache-Control: no-store` + `X-Robots-Tag: noindex, nofollow` 响应，并在 `app/robots.ts` 中配置 `Disallow: /go/`）。
- 默认全部工具均为 `is_affiliate: false`、`affiliate_url: null`（官网直达）；后续拿到正规推广链接后，仅需在对应条目填入 `https://` 推广地址并将 `is_affiliate` 设为 `true`，推送至 `main` 即可上线并自动切换为带披露标注的 `rel="noopener noreferrer nofollow sponsored"` 跳转。

---

## 手动本地校验与部署命令

```bash
npm run data:build
npm run data:validate
npm run test:monitoring
npm run lint
NEXT_PUBLIC_SITE_URL=https://jihui.fyi npm run build
npx wrangler deploy --config dist/server/wrangler.json
```
