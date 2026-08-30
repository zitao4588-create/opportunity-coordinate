# Weekly Review Reports

本目录保存机会库的周期复核报告。报告由 `scripts/review-opportunities.mjs` 生成，不包含 Cookie、账号凭据或页面正文。

- `npm run review:dry-run`：只生成本周复核队列，不访问网络。
- `npm run review:weekly`：只读访问公开 URL，记录 HTTP 结果和最多 512 KB 响应内容的 SHA-256，不申请、不登录、不提交、不部署。
- 页面读取失败只记录为 `read_error`，不会据此把机会状态改成“关闭”。
- 每周固定覆盖 18 条精选，并用稳定哈希轮换其余正式库与观察区；四个轮换组完成一轮全覆盖。

每份 JSON 报告都包含运行模式、安全边界、总体范围、轮换桶、状态汇总和逐条结果。
