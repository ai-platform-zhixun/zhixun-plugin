# Word · 证券公司人力资源季度报告

Windows 开发预览自 0.30.22 增加固定版式母版。进入“文字”的模板中心，选择“人力资源”下的季度报告。核对四页预览后使用模板，工作台创建并打开空白副本。用户可直接编辑和保存。独立使用无需人力插件。

- 本机用户目录 .zhixun/templates/hr-quarterly 中的 template.docx 与 page-1.png 至 page-4.png 由本机单独配置。母版须通过指定 SHA-256 校验。缺少配置时保留原模板中心，禁止用其他文件代替。单位模板、数据和截图不随插件交付。
- src/word-home.tsx 负责模板卡片和预览。src/quarterly-report.ts 对季度报告只接受预置母版和 32 位小写十六进制编号。quarterlyBlank 在 Documents/智询/人力数据报送 的独立子目录建立副本。quarterlyOpen 将编号映射到同目录规则下固定名称的 Word，检查真实路径、文件类型、大小及容器头。两者经 grantHistory 发一次性授权，沿用 catalog-open 和编辑器现有保存方式。
- 可选联动由人力画像工作台 1.0.95 发起。src/client.tsx 只在桌面接收 zx-office:quarterly。无编号进入模板中心，有编号打开已落盘稿件。有未保存内容时保留原文档，人力端可稍后重试。服务端校验桌面来源及会话，拒绝传入任意路径。关闭时移除监听。没有网络报送或生产数据接入。
- 升级保持入口、路径和一次性授权契约。模板变更须复核来源与摘要。运行 node --test tests/quarterly-report.test.mjs、npm run pack:all、npm run verify:web。先验证未安装人力工作台时使用空白模板，再验证打开生成稿、编辑正文和表格、保存重开、异常恢复与原件不变。独立预览、Windows 综合候选和 Linux 生产分别验收。
