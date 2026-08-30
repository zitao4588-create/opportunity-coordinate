# Monitoring Reports

`npm run monitoring:report` 根据最新公开快照生成本地 JSON 与 Markdown 周报；日期化报告和 `latest.*` 默认忽略，不提交到网站源码。

`npm run monitoring:weekly` 按以下顺序执行：

1. 只读复核公开机会页面；
2. 重建网站数据与公开监控快照；
3. 校验隐私事件、数据合同、代码和生产构建；
4. 生成待审报告与发布门状态。

报告只会给出 `blocked`、`needs_review` 或 `candidate`。即使是 `candidate`，生产部署仍需要人工确认；脚本不会自动 commit、push、保存 Sites 版本或部署。
