# 机会坐标 · 仓库开发指引

用中文沟通，先说明结果、影响页面和数据，再列出测试与未验证项。接手前读 [项目状态](docs/PROJECT_STATUS.md) 和 [跨端交接](docs/AI_HANDOFF.md)。历史记录只提供背景，按本次需求确定范围。

## 开始工作

1. 运行 `git status -sb`、`git rev-parse HEAD`，通过 GitHub 或 `git ls-remote origin refs/heads/main` 核对实时基线。远端不可达时说明限制，本地缓存可能过期。
2. 保留未提交和未跟踪的工作。续做已有 PR 时核对来源分支和最新 SHA，新任务从已核实的最新 main 开独立分支。遇到分叉先查差异，避免覆盖、强推或两个助手同时写同一分支。
3. 读 [README](README.md) 和相关源码。界面先读 [设计规范](DESIGN.md)，内容复查参考 [监控手册](MONITORING_RUNBOOK.md)，上线前读 [发布手册](DEPLOYMENT_RUNBOOK.md)。

## 按改动选入口

| 范围 | 文件与检查 |
|---|---|
| 页面 | 首页 `app/page.tsx`、机会库 `app/radar/`、详情 `app/opportunities/`、反馈 `app/cases/`。从实际入口验证深链、返回、搜索收藏、深浅主题、中文换行、键盘焦点、减少动态效果和手机触控。 |
| 内容 | 从 `scripts/screening.mjs` 查输入，`app/data/screening.json` 的 selected 控制 home、list、risk。改数据源后重新生成并审阅 `public/data/`。禁止仅改产物或用改日期冒充复核。 |
| 工具 | 从 `app/data/outbound-tools.json` 和 `app/go/[slug]/route.ts` 核对跳转。测试白名单、302、404 和回退，不跟随真实推广链接制造点击。 |

机会应写清资格、交付、验收、回款、成本、退出条件和来源。访问受阻不能证明项目关闭。分别标明自述、平台入账和独立核验到账。工具商业合作与读者机会分开，佣金不得影响排序。

## 验收与权限

按[交接手册](docs/AI_HANDOFF.md)执行与变更相关的检查，报告命令、退出码、失败原因和未测范围。构建会重写数据，优先用隔离副本。内容周检的 blocked、needs_review 均不可发布，candidate 仅可提请审核。

仓库按公开内容处理。不得写入私有交接、凭据、真实 .env、工单、个人路径或未公开调研。提交、推送、创建 PR、合并、部署、正式数据修改、外发消息均须本次对应授权。合入 main 将触发生产部署。不得自行改权限、收款或账户设置。
