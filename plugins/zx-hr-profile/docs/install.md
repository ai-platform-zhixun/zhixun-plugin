# 人力画像工作台 1.0.1 安装使用说明

本版本固定本地演示。打开组织画像或员工画像，在输入框下方核对“本地演示”。可选择洞察问题或在组织概览输入“统计人员状态”，展开计算依据，停止或新建对话。无模型开关和模型用量。

Windows x64 离线安装包使用智询桌面 DSH 0.3.0-rc.2，自带 Python 3.13.5、DuckDB 1.5.1 和交付时选定的画像快照。使用时无需安装其他运行环境、启动 WeKnora 或数据库服务，也无需登录或填写员工 Key。

## 安装与启动

1. 从有权交付数据的维护方取得人力画像离线安装包 `DCE SUPER HARNESS.exe`，按对方提供的 SHA256 核对文件。
2. 双击安装包，按向导完成安装。默认目录为 `D:\DCE SUPER HARNESS HR Offline`。
3. 在开始菜单搜索「DCE SUPER HARNESS 人力画像离线版」，启动后在工作台抽屉打开「人力画像」。

GitHub `main` 提供源代码、本说明和本次 1,532 人拟真快照。克隆仓库后可在 `plugins/zx-hr-profile/data` 找到文件。单独下载时保存为 `hr-profile.duckdb`。Windows 离线安装包由维护方提供。[下载拟真快照](https://raw.githubusercontent.com/ai-platform-zhixun/zhixun-plugin/main/plugins/zx-hr-profile/data/hr-profile.duckdb)

## 查看画像

| 任务 | 操作 |
| --- | --- |
| 查找员工 | 打开员工花名册，按姓名或完整工号查询。也可选单位或部门，或查看待轮岗名单。 |
| 查看组织 | 打开组织画像，选择集团、单位或部门，再进入所需维度或智询洞察。 |
| 查看个人 | 在花名册或部门成员列表中点选员工，打开员工概览、各维度或智询洞察。 |

智询洞察读取当前快照并在本机计算。数据更新后重新打开应用，查看新快照中的统计结果。

用 Excel 查看原始表时，可从仓库下载对应 CSV。工作台使用 `hr-profile.duckdb` 读取画像数据。[CSV 表索引和导入说明](https://github.com/ai-platform-zhixun/zhixun-plugin/tree/main/plugins/zx-hr-profile/data/csv)

## 更新数据与排查

1. 退出离线版，并将当前 `<安装目录>\resources\zhixun-hr-profile\data\hr-profile.duckdb` 备份到授权位置。
2. 由维护方提供采用兼容 P1 格式、带新 revision 的完整 DuckDB 文件。保留原文件名 `hr-profile.duckdb`，在同一位置替换。
3. 重开应用，核对花名册和组织人数。若提示数据不可用，检查文件名、路径、读取权限和快照格式。需要回退时，退出应用后恢复备份。

DuckDB 在工作台中以只读方式打开文件。能直接读取该文件的操作系统用户可以访问整份快照，交付范围和文件权限应与数据授权一致。

## 为开发者构建

在公共插件仓库的 `plugins/zx-hr-profile` 目录，使用 Node.js 24.9+ 和已有的离线 npm 缓存，执行以下命令。

```powershell
npm.cmd ci --offline
npm.cmd run typecheck
npm.cmd test
npm.cmd run pack:release
```

`release/zx-hr-profile-1.0.1.tgz` 是装入兼容智询宿主的插件归档。构建自包含 Windows 包时，准备[兼容的 data 快照和本机运行环境](local-data.md)，在已固定本版本归档摘要的配套智询桌面 RC2 仓库根目录执行以下命令。

```powershell
pnpm.cmd run package:desktop:win:x64:pilot --hr-local-data
```

打包命令报告 `Windows development candidate` 目录。候选安装程序位于该目录的 `desktop\DCE SUPER HARNESS.exe`。将安装包交给其他用户之前，使用隔离 Windows 配置验收首次启动、花名册、组织和员工画像，以及退出后的数据完整性。
