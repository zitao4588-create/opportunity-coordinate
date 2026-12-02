# 机会坐标（Opportunity Coordinate）

线上地址：https://jihui.fyi

AI 自动赚钱渠道与真人远程接单平台实测导航 —— 基于 **Next.js (`vinext`) + Cloudflare Workers + GitHub Actions** 构建与自动巡检更新。

## 核心栏目

- **AI 自动赚钱（84）**：区分「能直接提现（S1）」「有门槛 / 观望（S2/S3）」与「避坑 / 停服（S5/反向雇人）」，并附国内个人收款可行性实测结论。
- **真人远程接单（301）**：覆盖国内接单平台（`32`）与海外远程平台（`269`）。
- **待核实线索（261）**：暂未核确认入库的观察池来源。

## 本地开发与校验

```bash
npm install
npm run dev
```

数据构建与完整性验证：

```bash
npm run data:build
npm run data:validate
npm run test:monitoring
npm run lint
npm run build
```

## 自动更新架构

通过 `.github/workflows/scheduled-audit.yml` 按分层频率自动巡检官网连通性与停服特征：

- **高频 (`fast`)**：每周一、周四自动巡检在跑及观察中 AI 渠道。
- **中频 (`weekly`)**：每周一自动巡检高频项 + 国内真人全量 + 核心精选 + `1/4` 海外真人轮换。
- **低频 (`monthly`)**：每月 1 日自动覆盖全库 `646` 条。

安全差异自动合并并部署至 Cloudflare Workers；若遇到 S1 核心渠道异常或大批量变更，则自动创建待审核 PR，确保线上数据可信可控。
