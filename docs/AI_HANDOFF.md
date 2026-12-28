# 手机、Codex 与 Antigravity 交接

[开发规范](../AGENTS.md) · [Google 端入口](../GEMINI.md) · [项目状态](PROJECT_STATUS.md)

## 从手机发起

> 本次需求【页面、行为和验收条件】。接续【分支、提交或 PR】。先核对远端和本地差异，保护已有工作。完成后报告改动、测试、预览和未测项。本次只允许本地修改与验收，暂不提交、推送或上线。

同一任务一次只交给一个执行端。换端前先确认改动是否已获授权推送。仅在本地的修改需要留在原工作区继续，或经授权交付差异文件。只读客户端可整理需求，不要声称已修改远端。

## 复现基线

在不含真实环境文件的隔离工作区操作。先核对 Node.js ≥ 22.13 和 npm，检查锁文件差异。已有依赖用 `npm ls --depth=0` 验证。锁文件变化时用全新工作区执行 `npm ci --ignore-scripts --no-audit --no-fund`。顶层检查通过不能证明整个依赖树与锁文件一致。

以下命令适用于有 Git 元数据、无待处理数据改动的基线副本。使用提交中的日期可避免跨日漂移。

```bash
set -e
ref=$(git show HEAD:public/data/manifest.json | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).reference_date")
node -e "if (!/^\d{4}-\d{2}-\d{2}$/.test(process.argv[1])) process.exit(1)" "$ref"
export OPPORTUNITY_REFERENCE_DATE="$ref"
npm run data:validate
npm run test:monitoring
npm run lint
npm run build
git diff --exit-code HEAD -- public/data/
git status -sb
```

确认没有新增未跟踪产物。获准更新内容时改用真实复核日期，先运行 `npm run data:build`，再校验、测试、lint 和构建，逐项审阅预期数据差异。内容周检另跑 `npm run monitoring:weekly`，核对 `reports/monitoring/latest.json` 的 release_gate。

## 预览与发布

面向 main 的非草稿 PR 触发 [预览检查](../.github/workflows/preview.yml)。在 Actions 下载 `website-preview-<PR编号>`，保留一天。核对最新提交对应的首页、机会库、详情和反馈共八张截图，检查中文、溢出和深浅主题。另测交互，注明模拟尺寸或真机。

合并前重新核对 main 和授权范围。[部署流程](../.github/workflows/deploy-cloudflare.yml) 在 main 收到推送时触发。获准上线后对照远端 SHA、线上 `/version` 和 `/data/manifest.json` 的 data_version、content_hash，再检查核心页面。失败时核实回滚状态。

## 交给下一位

复制下表到任务回复，公开 PR 仅保留可公开内容。

| 字段 | 填写内容 |
|---|---|
| 定位 | 日期、分支、基线 SHA、最新 SHA、PR 链接或仅本地 |
| 需求 | 目标、受影响页面、数据范围、已作决定 |
| 进度 | 已改文件、未提交差异、冲突或阻碍 |
| 验收 | 环境、参考日期、命令退出码、测试数量、截图与交互结果 |
| 后续 | 未测项、下一步、需要重新授权的动作 |
