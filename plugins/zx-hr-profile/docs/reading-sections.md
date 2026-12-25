# P15 · 解读按总结、知悉、关注展示

员工和组织的两个概览、九个维度、两种视角与详略模式共用三段。总结给出最重要的判断，知悉解释证据和含义，关注给出可选行动或暂缓条件。每段一个自然段。此前的角色小标题、额外优势和面谈问题不再单列。资料不足不推断岗位缺口。未生成的数据摘要不冒充模型解读。保留依据和跟进操作，查询、图表及独立建议沿用原行为。

独立候选 0.1.37-sections.1 在 1560905 上使用 036 固定连接器。K197 与 H090 使用 src/reading-sections.ts 的 sectionPrompt 和 normalizeReading，三个字段沿用 title、analysis、advice，知悉中的事实与判断合并成一段。src/ReadingBody.tsx 输出三段，对象、角色、模型、详略切换保留原有隔离。无新增权限。新旧 UI 与后端随整包更新。

Windows Node 24.22.2 下 npm.cmd run typecheck、npm.cmd test 共 127 项、npm.cmd run pack:release、node scripts/verify-skill-package.mjs release/zx-hr-profile-0.1.37-sections.1.tgz 和 node scripts/verify-evidence.mjs 通过。DeepSeek V4.1 Flash 经插件接口生成十份，Chrome 对真实组件在 425 像素深色和 1100 像素浅色检查三段顺序与溢出共 20 次。未验收整机和生产。桌面记录见 portrait-sections.zh.md。
