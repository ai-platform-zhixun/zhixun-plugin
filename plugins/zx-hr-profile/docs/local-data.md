# P15 · 人力画像本地文件模式

使用自包含 Windows 安装包时，按[安装使用说明](install.md)操作。下方的本机部署步骤适用于开发者单独运行插件归档。

拥有数据文件的员工从 Windows 桌面查看花名册、组织与员工画像、九维明细、传统看板及本地智询洞察。继续按集团、单位、部门、工号和标签交集使用原统计口径。验收时断开 WeKnora，逐项通过宿主接口与工作台核对，并将结果与同一批源数据比较。

插件目录 `data/hr-profile.duckdb` 保存本机画像数据。插件服务端通过内嵌 DuckDB 只读打开，客户端继续使用原有的会话内宿主路由。文件缺失、格式不兼容、进程异常或越界时返回可重试错误；不换用其他数据集。数据由本机维护，离线文件的操作系统读权限决定可访问的人群。

本期只在 Windows RC2 开发线验证，现行 P1 快照字段与日期口径继续使用。真实源表接入、Web 生产部署和固定统计周期更新分别验收。插件包和 Git 只保留代码及操作说明。文件模式默认不调用宿主模型，规则解读与图表问答在本地完成。仅在授权拟真环境按[原生对话验收](streaming-insights.md)启用 scopedChat。宿主开关不解除 local 数据、制表和语义问答限制。

## 本机部署

1. 确认 `python -PB -c "import duckdb; print(duckdb.__version__)"` 成功。开发验收用 Python 3.13 和 DuckDB 1.5.1。已准备离线 wheel 的机器可运行 `python -m pip install --no-index --find-links <本机wheel目录> duckdb==1.5.1`。
2. 将兼容文件保存为 `data/hr-profile.duckdb`。插件装在归档中时，在启动智询的 PowerShell 会话设置 `$env:ZHIXUN_HR_DATA_DIR = 'D:/AI_Project/zhixun-plugin/plugins/zx-hr-profile/data'`。如果 Python 没加入 PATH，再用 `ZHIXUN_HR_PYTHON` 指定本机 Python 可执行文件的绝对路径。
3. 打开人力画像，进入员工花名册和组织画像。替换数据前先退出工作台，使用不同 revision 的完整新文件替换，再重新进入。读取失败时核对 Python、DuckDB、文件路径及当前 Windows 用户的读取权限后重试。

源表投影见 `runtime/tables.json`。文件须包含对应的 DuckDB schema 及表，并带一行 `snapshot_meta(schema_version INTEGER, edition VARCHAR, version VARCHAR, basis DATE, revision VARCHAR)`。当前协议为 `1`、`P1-20261219.1`、`2026-12-19` 与 32 位小写十六进制的版本标识。拟真数据的 edition 为 `simulation`，按同口径由本地维护方转换的非拟真数据使用 `local`，以隐藏拟真专用洞察。数据文件按照整库只读授权。

## 从旧开发环境一次性迁移

拥有原本机拟真库读取权限时，可在插件目录运行 `python -B scripts/migrate-file.py`。迁移脚本从原 WSL 容器的只读拟真数据源导出允许的字段，写入同目录临时文件后发布为 `data/hr-profile.duckdb`，目标已存在时退出。运行时完全使用本机 DuckDB 文件。

执行 `npm.cmd run build` 后运行 `node scripts/snapshot-check.mjs`，复验花名册筛选与分页、集团和部门人数、员工与组织九维、部门工时花名册、双标签交集、刷新和文件版本一致性。真实业务数据单独留在本机。
