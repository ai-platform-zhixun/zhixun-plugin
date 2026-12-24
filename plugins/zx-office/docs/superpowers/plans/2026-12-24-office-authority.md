# 三编辑器权限修复实施计划

依据 [操作权限与验收](../../verification/OFFICE-AUTHORITY.md) 和本机 GenOffice fa5b3a04 的 AgentLoop、原生工具与按钮预设。

1. 在 tests/office-authority.test.mjs 固定错误授权、丢失读取工具和错误回执的反例。使用实际按钮原文，先确认失败。
2. 在 src/office-intent.ts 解析本轮授权，src/office-run.ts 交叉检查实际可用工具与调用参数。复用已有技能授权，不放宽模板、选区和材料约束。拒绝混合越权操作。
3. 对齐 Word 选区、材料与原生动作。用实际工具结果处理提示。复测只读否定语和重复句，检查 Excel、PPT 入口的读写隔离。
4. 用合成文档对三类编辑器回放未授权写入和正常编辑。运行单元、双包、Web 与 Windows 独立候选验证。标记现场限制，保留原预览及并行修改。
