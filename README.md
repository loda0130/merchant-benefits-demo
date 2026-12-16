# 商家权益包 Demo

[在线演示](https://loda0130.github.io/merchant-benefits-demo/) · [产品需求](specs/PRD.md) · [迁移依据](specs/MIGRATION.md) · [验收与交接](specs/TASK.md) · [变更记录](specs/CHANGELOG.md)

用于联动评审权益包配置、权益优惠发放、购买与自动续订。仅使用虚构店铺，不连接真实审批、短信、支付、履约或财务系统。公开演示请勿录入真实商家信息。

## 两分钟验收

1. 打开「运营端 → 权益优惠发放」，找到云杉生活馆（100101）待审批的金牌 VIP 权益包。先到商家端确认原价 ¥20,000。
2. 回到权益优惠发放，点「模拟审批回调」，选择通过，再点该行「商家视角」。应出现定向券减 ¥2,000、应付 ¥18,000。切换至白帆家居可看到该店独立的优惠。
3. 回到云杉生活馆，立即购买。选择组合支付并指定余额 ¥8,000，微信或支付宝补 ¥10,000。确认支付，再模拟成功。
4. 在购买记录、运营订单和优惠申请详情核对同一笔订单。券状态应为已使用。模拟失败则券解除锁定。
5. 可在演示设置中重置本项目的本地数据，或添加虚构店铺后自行申请新券。进度只存在同浏览器同源存储中。两端可在同一浏览器的两个标签页同时打开。

## 本机工作台

使用 Node.js 22。Windows 双击「启动Demo.bat」，macOS 运行「启动Demo.command」。也可以从本目录执行 `node serve.mjs 4196`，打开 [本机工作台](http://127.0.0.1:4196/)。静态打开 [docs/index.html](docs/index.html) 可演示业务，本地文档写入需通过项目服务。

- 「说明PRD」上半部分由产品维护，支持粘贴截图。下半部分由开发工具按确认后的需求更新。
- 「会议纪要」区分修改事项和业务备忘。后续可以直接要求“读取会议纪要”“更新说明PRD”或“同步项目上下文”。
- GitHub Pages 使用 main 分支的 docs 目录。外部访客只读查看 PRD 和会议纪要，不能将改动写回仓库。公开仓库的 specs 也对所有人可见，提交前须检查文档与截图。

## 维护入口

| 目录或文件 | 用途 |
| --- | --- |
| docs/benefits/domain.js | 金额、可售范围、报价、审批、交易、续订和分档 |
| docs/benefits/fixtures.js | 初始数据与场景，按重置时刻计算相对时间 |
| docs/benefits/operations.js、editor.js | 运营列表、详情、发券及包配置 |
| docs/benefits/merchant.js | 商城、购买、自用、赠送、已购与权益 |
| docs/benefits/shared.js、workspace.js、workspace.css | 通用控件、存储、路由、时钟、布局 |
| docs/ui、docs/components.html、docs/app.js | 母模板组件、文档入口与组件库示例 |
| tests | 业务规则与隔离浏览器回归，测试产物留在 .tmp |

直接运行 `node --test tests/domain.test.cjs`。浏览器回归需本机 Chrome 和可解析的 playwright-core，运行 `node tests/browser.cjs` 与 `node tests/preview.cjs`。测试使用临时项目副本及虚构数据，不写入正式需求或纪要。

项目基于 pm-demo-template 1.4.2，独立维护，无构建依赖。
