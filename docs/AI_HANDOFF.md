# 手机、Codex 与 Antigravity 交接

[开发规范](../AGENTS.md) · [Google 端入口](../GEMINI.md) · [项目状态](PROJECT_STATUS.md)

## 云端和本地都先做这一步

1. 先读根目录 [AGENTS.md](../AGENTS.md) 和[定稿记录](PROJECT_STATUS.md)。核对工作区、远端 main、任务分支及未提交差异。云端旧任务若缺少以下文件，先比较最新 main 的规则和任务差异，保留已有工作，不用旧快照覆盖主分支。
2. 交代目标、范围、不能改变的行为和可观察的验收结果。默认由本地负责结构与 UI 改版。云端处理资料、测试或明确指定的修复，不顺带换视觉、重做信息架构或调整推荐顺序。用户另有明确指示时按该指示执行。
3. 改页面先读[设计规范](../DESIGN.md)，对照当前主分支实物与获准版本。先留同一页面、数据、屏宽及主题的修改前画面。改内容先读[筛选与核实标准](SCREENING.md)和[监控手册](../MONITORING_RUNBOOK.md)，按编号列出结论和依据。新增长名称、作者或人群标签也要验两端布局。

## 从手机发起

> 本次需求【页面、行为和验收条件】。接续【分支、提交或 PR】。先核对远端和本地差异，保护已有工作。完成后报告改动、测试、预览和未测项。本次只允许本地修改与验收，暂不提交、推送或上线。

同一任务一次只交给一个执行端。换端前先确认改动是否已获授权推送。仅在本地的修改需要留在原工作区继续，或经授权交付差异文件。只读客户端可整理需求，不要声称已修改远端。新任务以含最新规则的分支为起点。旧任务先通过 `git diff HEAD..origin/main -- AGENTS.md DESIGN.md docs/` 核对规则差异，前提是已确认本地远端引用与 GitHub 一致。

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

## 按任务验收

**纯文档**　检查链接、现行规则与数据、敏感信息及 `git diff --check`。确认变更只有预期 Markdown，避免为改说明重写业务数据或部署正式站。

**内容**　逐项复查新增、退出、变更和高曝光项目，核对每项参与资料与引用。用 `node scripts/reading-report.mjs` 复算顺序。报告筛选总量、入选、精选、避坑、排除及变化原因。周检必须覆盖全部公开编号。受限项记录替代依据。只有 `candidate` 能提请发布，不能自行上线。

**页面与交互**　完成上面的构建后，在隔离环境用 Python Playwright 和 Chromium 验证。可用 `CHROMIUM_PATH` 指定浏览器。先确保端口空闲，勿复用不明服务。

- `python3 tests/ui-smoke.py` 自启并关闭 3719 上的本地站。另用 `node_modules/.bin/vinext start --hostname 127.0.0.1 --port 3728` 运行本次构建，待可访问后从另一终端运行 `python3 tests/ui_personal.py`。后者检查首页与机会库所有行、两种主题、18 种屏宽及筛选和旧链接。结束仅关闭本次启动的服务。脚本中的跳转测试仅用于本地。
- 对照修改前后的首页首屏、`/#picks`、`/radar`、`/radar?view=risk`、有效详情和 `/cases`。至少检查桌面与窄屏的浅色及深色。等字体和展开动画稳定，再看标题旁双标签、右侧反馈、独立箭头、长中文、深色对比及页面溢出。首页与机会库同一编号的人群和反馈必须一致。
- 实际切分类、人群及反馈，检查计数和清空结果。试搜索、收藏与取消、详情返回、手机抽屉、键盘焦点、Esc、减少动态效果、连续主题切换和刷新恢复。检查工具分组及反馈入口，核对外链目标但不制造推广点击。
- 记录哪些检查已执行、未执行及原因。云端不能运行浏览器时保留差异和具体待查入口交回本地，不能把构建成功写成视觉通过。

## 预览与发布

面向 main 的非草稿 PR 触发 [预览检查](../.github/workflows/preview.yml)。在 Actions 下载 `website-preview-<PR编号>`，保留一天。核对最新提交对应的首页、机会库、详情和反馈共八张截图，检查中文、溢出和深浅主题。[预览脚本](../.github/preview.mjs) 只截桌面浅色与手机尺寸深色，并启用减少动态效果。另测反向配色、动效与交互，注明模拟尺寸或真机。

合并前重新核对 main 和授权范围。[部署流程](../.github/workflows/deploy-cloudflare.yml) 在 main 常规推送时触发。纯文档同步且未授权部署时，确认差异只有文档，按 [GitHub 跳过工作流说明](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs) 隔离提交并核对结果。不得对代码、数据、工作流或需要必选检查的 PR 使用跳过标记。获准上线后对照远端 SHA、线上 `/version` 和 `/data/manifest.json` 的 data_version、content_hash，再检查核心页面。失败时核实回滚状态。

## 交给下一位

复制下表到任务回复，公开 PR 仅保留可公开内容。

| 字段 | 填写内容 |
|---|---|
| 定位 | 日期、分支、基线 SHA、最新 SHA、PR 链接或仅本地 |
| 需求 | 目标、执行端、受影响页面、数据范围、已作决定与须保留的行为 |
| 进度 | 已改文件、未提交差异、冲突或阻碍 |
| 验收 | 环境、参考日期、命令退出码、测试数量、截图与交互结果 |
| 后续 | 未测项、下一步、需要重新授权的动作 |
