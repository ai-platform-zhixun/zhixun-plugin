# Excel 所内报送与制图 Implementation Plan

**Goal** 在现有工作簿内从任务报送附件生成可追溯明细、公式汇总和可编辑图表。

**Architecture** 沿用附件读取、命令写入、原生图与保存日志。本人指令决定写入和图表范围，本机核验整批资料。

**Tech Stack** Node 24、TypeScript、GenOffice、Univer、桌面配套 Python、Microsoft Excel。

**Spec** [Excel PRD](../../sheets/EXCEL-PRD.md) 与 [执行设计](../../architecture/SHEETS-AND-SLIDES.md)。

1. 在 tests/task-summary.test.mjs 和 office-run 测试中证明现状无法一次授权、核对和生成。补充异常与只读用例。
2. 在 sheet-authority、office-run、sheet-source-tools 中限定工具和意图。task-summary 生成两表计划，沿用 sheets-source-core 与 sheets-sources 原生写入，核验后制图。失败时检查部分回执并撤销。
3. 用配套 Python 构造合成样本，验证异序、漏项、重复、取消、异常状态和零分母。独立比对每行与图表引用。
4. 跑 npm.cmd test、离线打包和隔离原生测试，再以真实客户端和模型执行建表、汇总制图、改数、另存重开。用 Excel 复算和修改验证。按实测区分覆盖范围，未通过项不标验收。

5. 按用户追加方向，人力培训改为主验收。先测同名、重复、归属矛盾，再加按工号的公式跟踪。以 500 人、1,500 条培训数据核验每行、每人和总计，重验修改、打印与图表。

### E05 人力三场景串联

6. 先测只读权限、主键与配套表失败、调动生效日、双向审批、课程漏报，再扩展附件核对工具，复用现有结果表和撤销路径。
7. 从 E03、E05 两批合成材料验证工号及身份映射，另建可复现的漏报和冲突副本。原生编辑器跑撤销重试，真实隔离客户端加 MiMo 跑只读、制表、另存重开。逐项核对来源及 Excel 读取结果和输入摘要。若核对失败先定位并重跑，保留失败记录。通过后同步验收、备份和主线，保持并行改动。
