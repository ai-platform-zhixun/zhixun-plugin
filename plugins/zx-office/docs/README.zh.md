# 智询办公插件设计与验收

[0.30.21 首页图标、编辑器标题与升级检查](architecture/OFFICE-BRAND.md)

[0.30.18 单用户 Web 部署、权限和回滚](architecture/SINGLE-USER-WEB.md)

[0.30.0 公共源码、双包构建和单用户 Web 验收边界](architecture/SHARED-PACKAGES.md) · 本轮状态优先于下文早期路径和分阶段记录。

[English](README.md) | 中文

评审 Word 工作台先读[产品需求文档](word/WORD-PRD.md)，按员工手中的材料、想完成的任务和可接受的结果核对范围。评审稿中的目标与已发布能力分开记录。

从 Word 模板中心新建开源引入评估时，先看[使用说明](word/templates/OPEN-SOURCE-REVIEW.md)。开发同类模板从[专业模板开发指南](word/WORD-TEMPLATE-DEVELOPMENT.md)开始。

| 要解决的问题 | 文档 |
| --- | --- |
| 保留 Windows 桌面版，增加 Linux Web 生产支持（实施中） | [实施与验收索引](verification/OFFICE-DUAL-RUNTIME.md) · [R1 合并评审稿](verification/LINUX-WEB-REVIEW-R1.md) · [需求与验收](architecture/OFFICE-DUAL-RUNTIME-PRD.md) · [改造方案](architecture/OFFICE-DUAL-RUNTIME.md) · [实施计划](superpowers/plans/2026-12-22-office-dual-runtime.md) |
| 表格欢迎页、工作簿回访和任务输入 | [Excel 工作台需求](sheets/EXCEL-PRD.md) · [桌面与 Microsoft Excel 验收](verification/EXCEL-HOME.md) |
| Excel 业务评测、智能制图和优先级 | [优化开发计划](superpowers/plans/2026-12-21-excel-evaluation.md) · [助手快捷气泡](superpowers/plans/2026-12-21-excel-starters.md) · [逐项验收](verification/EXCEL-EVALUATION.md) |
| 普通员工模拟使用纪要模板，哪些任务能完成，哪些问题须先修 | [Word 工作台首轮产品评测与问题清单](verification/WORD-ROUND-1.md) |
| 三端如何分配权限、路由和执行职责 | [办公运行架构](architecture/OFFICE-ARCHITECTURE.md) |
| 上传多份材料、处理大文件、控制模型输入 | [Word 材料写作实施方案](word/WORD-MATERIALS.md) |
| 选区、修订、核对依据和原件保护 | [主笔辅助](word/WORD-COWRITING.md) |
| 三端如何隐藏历史、全局检索、恢复上下文和切换模型 | [会话与模型选择](architecture/CONVERSATIONS.md) · [三端回访验收](verification/OFFICE-CONVERSATIONS.md) |
| 表格重算、演示草稿、停止与恢复 | [Excel 与 PPT 的编辑及恢复](architecture/SHEETS-AND-SLIDES.md) |
| 早期 Word 会话隔离与迁移 | [Word 历史验收](verification/WORD-SESSIONS.md) |
| 上会材料如何生成对应文稿 | [开源引入评估](word/templates/OPEN-SOURCE-REVIEW.md) · [技术架构委员会纪要](word/templates/COMMITTEE-MINUTES.md) |
| 哪些能力经过了实测 | [办公运行架构验收](verification/OFFICE-VERIFICATION.md) · [材料写作验收](verification/WORD-MATERIALS.md) |

## 维护边界

- 通用运行约束放在 `architecture/`。Word 跨模板规则放在 `word/`，每套模板只在 `word/templates/` 补充自己的业务规则。
- 验收记录放在 `verification/`，标清版本、样本、结果和未覆盖项。测试数据和评分规则保留在[测试目录](../tests/word/templates/)。
- 母版、封皮和专属技能继续使用源码内的交付路径。源码与工作台的安装方式见[项目目录](../)。

[独立内核需求与设计](architecture/OFFICE-INDEPENDENT.md) · [执行计划](superpowers/plans/2026-12-23-independent-engine.md)
