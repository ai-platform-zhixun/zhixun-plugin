# P15 · 人力数据部署

## 1.0.48 · 飞创单岗样本

H089 H091。独立入口 `preview-portrait.cmd` 使用 `data/engine/hr-data.duckdb`。本批 SHA-256 为 `6afb36823f03c7921d0f060f0cee5aa86e9b7dcb42517efd82c3a44c97db75cd`，25,702,400 字节，54 表、592,294 行。只接受通过完整文件校验的本地批次，不能仅凭表名启用。服务端核对文件，前端按修订号区分目录、画像和缓存。目录及员工资料均不打入归档。综合预览的版本与数据入口以该机验收记录为准，旧插件不能读新批次。

变更批次先在独立目录按 [V2 复验流程](portrait-v2.md) 检查，再退出旧读取进程，核对源、目标与保留副本的摘要。同一分区使用硬链接替换入口，保留可恢复的旧批次。禁止在硬链接上原位改写。切换后重启工作台，核实部门数、技能筛选、实际任务和文件大小。未知摘要应拒绝，保留失败信息并重新选择可识别的批次。不要更换现有用户标签库。

## 1.0.43 · 只读合成库

[本批口径及验证](portrait-v2.md)。使用 `data/engine/hr-data.duckdb` 与 `data/python/Scripts/python.exe`。V2 查询不创建标签记录或汇总文件。旧版用户标签、历史设计样例与当前业务库分离。开发预览与原方案数据在同一 NTFS 分区上可用硬链接，按文件标识核算磁盘占用。只读核验前后比较 SHA-256、字节数、记录主键、表数和日志。下文所有旧版迁移脚本只适用于相应版本，禁止对 V2 执行。

## 历史双库 · 1.0.3 至 1.0.41

## 飞创公司组织调整 · 1.0.39

本期展示飞创 14 个直属部门，沿用 402 名员工，统一调整主岗、行政归属、现岗名称和汇报关系。智能产品部在册 20 人，其中 10 人在 2023-11-30 至 2026-11-30 首次加入集团。按人去重，内部换岗不重置入职时间。组织树、部门花名册、员工履历和画像按同一批次核对。其余六家单位归属不变。

仅处理授权的演示批次。用随附 Python 和 `scripts/reorganize-feichuang.py`，依次传入原 V1.3 业务库和不存在的目标文件。先运行 `tests/feichuang_test.py` 加目标路径核对，再发布。保留原始采集记录作来源追溯，规范表记录新设定。模板和用户标签库不覆盖。使用独立发布编号隔离旧任务结果。原先 23 名部门待核中的飞创 10 人已归属，其他单位仍有 13 人待核。

复验 FC14 时，用随附 Python 运行 `tests/profile_coverage_test.py --ui-data`，核对 81 个有在册人员的部门和 456 项维度。运行 `tests/field_rules_test.py` 和 `tests/tag_workflow_test.py`，按部门生成 81 个结果，三年考核可比 1,396 人，缺少完整记录 136 人。23 人缺学历资料，和 13 人部门待核分别计算。

## 业务范围

花名册、查人、员工与组织画像、九维明细、本地洞察与会话、分析引擎使用 V1.3 组织标准化数据，统计日为 2026-12-19。工作台只接受宿主指定的数据目录。前端不得传文件路径、表名或 SQL。

- `data/engine/hr-data.duckdb` 只读。通过 `ingest.release` 校验模型、映射、范围和日期，核对结构指纹。前台查询在本次连接创建临时投影，关闭时释放。没有第三份持久化业务库。
- `data/engine/hr-profile.duckdb` 仅作空模板。首次打开画像或使用标签时按来源路径初始化 `%LOCALAPPDATA%/Zhixun/hr-profile/<路径摘要>/hr-profile.duckdb`。标签管理在此库保存语义、规则、任务、结果和证据。画像仅展示当前批次、对象、有效日期、范围和启用版本一致的正式观察结果。标签交集或含下属合计没有对应对象时不展示。洞察页面按业务事实计算，尚无已发布的独立洞察记录。
- 插件源码模式可设 `ZHIXUN_HR_DATA_DIR` 指向包含 engine 的本机目录，`ZHIXUN_HR_PYTHON` 指向本机 Python 可执行文件。Windows 离线装配内含 Python 3.13.5 和 DuckDB 1.5.1。无需另启数据库或 WeKnora。
- 部门由单位及完整行政路径区分。13 名待核人员只计入所属单位及集团。七家直接单位人数互斥，行政服务公司含下属合计 512 人不得再加进集团人数。学历、司龄与分析引擎采用同一口径。
- 年内出差按起止日期均在统计期内的登记计算，休假天数按出勤中请假日期去重，完整周采用 12 月 7 日至 13 日的有效工时。计划轮岗、预计退休日、核准编制、分类材料和分角色反馈没有依据时显示未登记或空值。专项测评不推断为 360 反馈。
- 文件缺少、角色错误或校验失败时，相关请求停止并可重试。退出应用后检查目录、基准日、两库角色与用户工作库权限。升级保留用户工作库。移动业务库目录会生成独立工作区，迁移前需单独备份。旧外层画像文件和 CSV 不参与查询、回退或装配。

## Windows 本机复验

在插件目录使用 Node.js 24.22.2 和现有离线依赖。全新开发检出可使用完整缓存运行 `npm.cmd ci --offline`。数据由授权维护方本地提供。以独立预览验证前后台，不能替代整机或生产验收。

```powershell
npm.cmd run typecheck
npm.cmd test
$env:ZHIXUN_HR_DATA_DIR = (Resolve-Path data).Path
$env:ZHIXUN_HR_PYTHON = (Resolve-Path data/python/Scripts/python.exe).Path
& $env:ZHIXUN_HR_PYTHON -PB -X utf8 tests/standard_source_test.py
& $env:ZHIXUN_HR_PYTHON -PB -X utf8 tests/portrait_source_test.py
& $env:ZHIXUN_HR_PYTHON -PB -X utf8 tests/tag_workflow_test.py
node scripts/snapshot-check.mjs
.\preview-portrait.cmd --smoke
.\preview-analysis.cmd --smoke
```

前台断言 1,532 人、88 个有直接归属的部门编号、23 名部门待核、同名部门不合并，九维明细可读。发布标签后在员工画像可查，停用后重新读取不再返回。预览脚本省略 --smoke 即可交互。部署前另验 Windows 综合包和权限。Linux 浏览器生产环境未验收。
