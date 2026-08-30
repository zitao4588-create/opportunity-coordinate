# Opportunity Radar Deployment Runbook

更新日期：`2026-08-30`

## 当前线上基线

- Sites 项目：`appgprj_6a8b431c94a48191a9426604e0e04e5f`
- 名称：`机会坐标`
- 正式地址：`https://opportunity-coordinate.zitao4588.chatgpt.site`
- 当前状态：`active`
- 最新保存版本：`v3`
- 当前访问模式：`custom`
- 当前操作者角色：`owner`
- owner-only 复核：通过。允许用户 1、允许组 0，适合在明确授权后使用 private-site 部署路径。
- OpenAI Sites 不提供无影响的部署预览；任何部署 URL 都是生产 URL。`current_preview_url` 当前为 `null`。

## 本地候选验收

- `npm run data:validate`：通过；正式库 369、精选 18、索引 215、观察区 261、Top 10 为 10。
- `npm run lint`：通过。
- `npm run build`：通过。
- 业务页面 chunk：`91,721 bytes`；旧基线 `669,798 bytes`。
- 构建未再出现单页 chunk 超过 500 KB 的警告。
- 浏览器：桌面与手机端均无横向溢出；筛选、URL 恢复、搜索、分页、Top 10、观察区已实测；控制台无 warning/error。
- 本地预览：`http://localhost:3000/`，只在本地开发进程存活期间可访问。

## 发布权限门

以下动作必须逐步确认，不能把“六项实施”解释为自动公开发布：

1. G2：把当前准确范围 commit。
2. G3：获取 Sites 短期仓库凭据并 push 当前 commit；凭据只用于单条 Git 命令，不写入 remote、配置或日志。
3. 保存新 Sites 版本：`commit_sha` 必须等于已推送分支的当前 HEAD，构建归档必须来自同一源码状态。
4. G5：将已保存版本部署到生产。因为 Sites 不存在真正的预览部署，这一步会改变正式地址内容。

## 发布步骤

1. 再次运行：`npm run data:validate && npm run lint && npm run build`。
2. 检查 `git status --short` 与 `git diff --check`，排除无关改动和敏感内容。
3. 获得 G2 后创建单一候选 commit，并记录 commit SHA。
4. 获得 G3 后向 Sites 请求短期、仓库范围内的写凭据，以一次性认证方式 push；不得打印或持久化 token。
5. 用 Sites 当前提供的官方打包方式封装成功的 `dist`，确认归档包含 `dist/.openai/hosting.json` 且项目 ID 未变化。
6. 保存站点版本，记录用户可读的版本号和 opaque version ID。保存版本不等于部署。
7. 向用户报告保存版本、构建证据和正式目标，再获得 G5。
8. 使用 owner-only 的 private-site 部署路径发布该保存版本，轮询到 `succeeded` 或 `failed`。
9. 访问正式地址，复核标题、四象限计数、Top 10、数据文件、手机布局和访问控制。

## 回滚

当前可用的已保存回滚版本：

- `v3`：commit `79941a179c4f4331cb68e71793790651f70229c3`
- `v2`：commit `743db3b833b1207ef60e25bb7076dffcd18364e0`
- `v1`：commit `938181fbe352b81351fd6c7051afa7ca1f72a641`

回滚本身也是生产部署，必须先确认目标版本。选择对应的已保存 version ID，执行 private-site 部署并完成同样的线上 postflight；不得用本地 reset 或覆盖 dirty worktree 代替回滚。

## 当前执行状态

- 当前工作区有尚未提交的本轮改动。
- 当前 Git 仓库没有 remote。
- commit、push、保存版本和生产部署已于 2026-08-30 获得 G2–G5 精确授权，正在顺序执行。
- 当前环境没有暴露名为 `sites-hosting` 的打包技能或 `package-site.sh`；保存版本前必须使用当次 Sites 能提供的官方打包路径，不能猜测归档格式。
