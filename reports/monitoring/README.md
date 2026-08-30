# Internal Content Review Reports

`npm run monitoring:report` 根据最新机会数据和只读复核结果生成内部 JSON 与 Markdown 周报；报告默认忽略，不提交到网站源码，也不提供公开网站路由。

`npm run monitoring:weekly` 按以下顺序执行：

1. 只读复核公开机会页面；
2. 重建网站数据与内部内容复核快照；
3. 校验隐私事件、数据合同、代码和生产构建；
4. 生成待审报告与发布门状态。

报告只会给出 `blocked`、`needs_review` 或 `candidate`。它属于内部内容维护，不是访问量统计。即使是 `candidate`，生产部署仍需要人工确认；脚本不会自动 commit、push、保存 Sites 版本或部署。
