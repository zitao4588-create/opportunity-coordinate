# 机会坐标（Opportunity Coordinate）

线上地址：https://jihui.fyi

AI 变现渠道与真人远程接单平台规则导航 —— 基于 **Next.js (`vinext`) + Cloudflare Workers + GitHub Actions** 构建与自动巡检更新。

## 核心栏目

- **AI 渠道（84）** 按规则精选、观望、避坑、存档分组。精选允许为空，评分衡量资料完整度，不能推断有人收到款项。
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

## 统计与复查

正式域名 jihui.fyi 默认使用 Cloudflare 区域流量统计汇总 8 类操作。浏览器只向本站 /metrics/ 下的固定路径发送空 POST，省略凭据，来源只保留站点。尊重 DNT 和 GPC。不存用户级轨迹。若启用 Umami，停用这些请求。Cloudflare Web Analytics 与此处的区域请求数是两个不同指标。

在 Cloudflare 的 httpRequestsAdaptiveGroups 按主机、POST、路径和 204 状态统计，只计入 lib/monitoring.mjs 列出的 8 个正式路径。测试时从带 #verify-events 片段的新页面开始，单独统计 /metrics/qa- 前缀。动态采样、拦截和重复请求会影响数量，不能当作独立访客或成交。纠错点击不等于提交成功，外链点击不等于成交。

使用 Node 22.13 至 22.17 时，执行测试前设置 NODE_OPTIONS=--experimental-strip-types。建议直接用 Node 24。日常构建使用仓库内 app/data 的版本，外部原始资料仅在重跑 sync:audit 时需要。

## 案例核验

/cases 只列经授权、脱敏并人工核对过原始凭证的经历。原件、账号、姓名、订单号、银行信息和联系方式均留在仓库外。未完成审核的尝试只在私下记账。没有通过复核的记录时，保留空数组。

1. 先核对准入规则和来源。逐次记录获客方式、投入时间、成本和结果。未成交也记录，只有入驻凭证时只到 L3。成交需真实买家的订单，到账需相应结算记录。测试支付和内部积分均不算。
2. 经人工复核且获准公开后，向 app/data/verified-cases.json 追加记录。字段为 id（case- 开头的小写标识）、channel（正式渠道 ID）、origin（自有流量、平台分发、主动接单、客户转介、其他或暂无客户）、currency（CNY、USD、EUR 或 HKD）、cost_minor（最小货币单位，未知用 null）、reviewed_at（复核日期）、approved（必须为 true）、steps。仅支持同币种，不能确认时不拼凑。
3. steps 依次为 onboarding、order、payout，不能跨案例拼接。每步含 stage、date、amount_minor 和 sha256。日期为 YYYY-MM-DD。入驻金额为 null，成交和到账均为正整数。
4. 每步附 public/proofs/<id>-<stage>.txt，写入案例标识、渠道、阶段、日期和可公开的核对依据。金额单占一行，以币种、空格、最小单位整数表示。以该 UTF-8 文件计算 SHA-256。文件内容需再次人工检查脱敏。校验程序只检查结构与文件一致性，无法判断原始交易的真伪。
5. 运行数据构建、校验、测试和生产构建。安装 Python Playwright 与 Chromium 后可用 python tests/ui-smoke.py 做本地回归，浏览器可执行文件可通过 CHROMIUM_PATH 指定。原始研究复跑需要 2026-08-29 对应目录，可设置 AUDIT_ROOT，目录下应含 output。
