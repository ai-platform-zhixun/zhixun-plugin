# Excel 欢迎页实施计划

依据 [Excel 工作台需求](../../sheets/EXCEL-PRD.md) 和[入口设计](../../architecture/SHEETS-AND-SLIDES.md)，按以下顺序实施。保持原生文件权限及工作簿会话，离线构建。并行工作区仅提交本轮差异。

1. 在 scripts/professional-homes-test.mjs 先验证绿色 X、无任务框、模板预览和四种编辑器操作。用旧版运行 node scripts/home-test.mjs --tasks 确认失败。
2. 从 src/word-home.tsx 提取共享页头、继续编辑和文件列表。在 src/home.tsx 分派表格页，复用现有样例与收藏。用 610、1024、1440 像素深浅界面核对溢出和文字回归。保留加载与恢复保护。
3. 在 scripts/sheets.mjs 接入原生助手，空输入才给出任务示例。模板经原有 compose 预填。验证未发送、未覆盖和工作簿回访，失败时保持手动编辑。
4. 离线独立构建插件，运行 npm.cmd test、首页和原生表格回归。桌面候选在无占用时隔离运行，核对 Word、Excel、演示及文件保存。任一项受阻单列，保留旧包。提交前后检查设计同步。
