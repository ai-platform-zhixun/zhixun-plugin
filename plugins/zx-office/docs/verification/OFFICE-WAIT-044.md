# 0.30.44 · 主聊天及 Word 等待反馈

2027-01-03 · P07 K212 K215 H096 H098 · Windows 本机 Web 开发候选，未发布。

## 等待与思考的区别

- 主聊天收到匹配的 turn.accepted 后，复用人力画像 Loading 的行内布局、智询标识、160 毫秒淡入延迟和 1.8 秒浮动周期。减少动态效果时静态显示。原有 FirstOutputNotice 继续按受理时间计算，满 5 秒无有效输出切换回原沙漏和「算力不足，请等待...」。这条提示由计时触发，不是服务器诊断结果。首段有效输出、停止、失败等继续由原轮次控制。仅为展示，无推理调用。
- 运行计时独立保留。Web 的 conversation-slots.jsx 仍使用「智询正在梳理中，已用时 4 秒 ···」和圆环流光。Desktop 0.3.0-rc.2 的桌面标记启用 zhDesktopPilot，RunningStatus.tsx 使用彩色智询标识及「智询工作中，用时 4秒 ···」，不开文字流光。两端分析和思考步骤的中文词条一致。未改主聊天两端运行文案或 DSH 底座。
- 转入确认、文档工作台启动和文件操作显示当前步骤。GenOffice 通过 scripts/word-sessions.mjs、scripts/engine.mjs 引入本地组件和样式，连接会话、空回复等待、材料、校对及选区建议各自跟随原状态。保留既有停止、错误、重试、未保存提示和权限。文件操作不触发模型。独立包与宿主各自内置标识和组件，不从人力画像或彼此仓库加载。升级时同步核对两份 generation-wait 组件及配色、动效和文案。
- 主站和插件可以分步升级。先登记插件包再更新主站。无新协议、授权、持久字段或预装变更。三端共用的 Office 外壳改变打开、保存反馈，Word 内部助手变更随插件版本生效。没有调整 Excel、PPT 专用生成流程。未修改桌面主聊天，因此底座定制清单无变更。

## 验收边界

- 主站在 zhixun 目录执行 npm.cmd run verify:dsh、npm.cmd run typecheck、npm.cmd run build 和 npm.cmd test，591 项通过。Chrome 159 正式构建以合成流运行 scripts/verify-first-output.cjs，核对早期标识、减弱动态效果、原 5 秒红色提示、正文到达、窄屏和暗色。开发服务首次检查动态导入失败，按构建产物复验通过。桌面运行状态组件 vitest 5 项通过。
- 插件 npm.cmd test 首轮系统进程占用检测超时，单独复测 16 项通过，node --test --test-concurrency=2 tests/*.test.mjs 通过 539 项、跳过 3 项。npm.cmd run pack:all 已构建三个编辑器、shell 和 Windows 原生工具。Ubuntu 报 HCS_E_CONNECTION_TIMEOUT，仅从本次构建生成独立 Windows 验收包，未构建配对 Linux 归档。
- 设置 ZX_OFFICE_TEST_ARCHIVES 指向这一版的 Windows Web 及引擎归档并配置本机 OPENSSL_CONF，npm.cmd run verify:web -- --windows 通过。使用 Web 主站构建、测试宿主接口和合成模型，三种文件工具写入、重开、外部变化保护、撤权和释放通过。另在 Word 延迟 workspace 和 start 响应，核对标识加载、动画、可编辑正文与退出。未逐个诱发所有快操作或异常，未验证真实模型、Chrome 86、生产 Linux、桌面整机或生产预装。对比文档工作台与主聊天时不能把本文等待组件当作主聊天推理计时。

RC2 目录、用例、主台账通过。旧桌面检出比较未通过，旧版与 RC2 的预览摘要及 F/H/K 编号上限已有差异，不覆盖旧版。代码备份按本轮差异隔离，分支 backup/office-wait-03044-20270103。Windows 验收包按本机工作区构建，包含既存的选区校对改动，备份未纳入这些无关改动。
