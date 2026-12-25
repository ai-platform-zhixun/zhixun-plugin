# 人力画像本地数据

工作台从此目录只读打开 `hr-profile.duckdb`。安装到只读目录时，可通过宿主环境变量 `ZHIXUN_HR_DATA_DIR` 指向独立的本机 `data` 目录。

`main` 提供经过本机验收的 1,532 人拟真快照。克隆仓库后文件已在本目录，也可以从 GitHub 下载原始文件。文件大小为 22,294,528 字节，SHA256 为 `636622337810577c041207d6dcc26ec4571067b679911ec07310c3b915598485`。[下载 hr-profile.duckdb](https://raw.githubusercontent.com/ai-platform-zhixun/zhixun-plugin/main/plugins/zx-hr-profile/data/hr-profile.duckdb)

同一份快照已按表导出 CSV，可按来源表查找并用 Excel 导入。每日工时表分成两份，适配 Excel 单工作表行数上限。[CSV 表索引和导入说明](csv/README.md)

安装、替换与复验见[安装使用说明](../docs/install.md)和[本地文件模式](../docs/local-data.md)。
