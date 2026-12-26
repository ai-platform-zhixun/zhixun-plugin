# 人力画像工作台 1.0.2 安装使用说明

组织和员工画像使用本机数据，输入框不显示模式标签。使用预设问题或在组织概览询问人员状态。无模型开关或用量。

Windows x64 离线安装包使用智询桌面 DSH 0.3.0-rc.2，自带 Python 3.13.5、DuckDB 1.5.1 和V1.3 业务库和标签库模板。使用时无需安装其他运行环境、启动 WeKnora 或数据库服务，也无需登录或填写员工 Key。

## 安装与启动

1. 从有权交付数据的维护方取得人力画像离线安装包 `DCE SUPER HARNESS.exe`，按对方提供的 SHA256 核对文件。
2. 双击安装包，按向导完成安装。默认目录为 `D:\DCE SUPER HARNESS HR Offline`。
3. 在开始菜单搜索「DCE SUPER HARNESS 人力画像离线版」，启动后在工作台抽屉打开「人力画像」。

GitHub 仓库提供源代码和本说明。画像快照与含快照的安装包由获授权的维护方保管并交付。

## 查看画像

| 任务 | 操作 |
| --- | --- |
| 查找员工 | 打开员工花名册，按姓名或完整工号查询。也可选单位或部门，或查看待轮岗名单。 |
| 查看组织 | 打开组织画像，选择集团、单位或部门，再进入所需维度或智询洞察。 |
| 查看个人 | 在花名册或部门成员列表中点选员工，打开员工概览、各维度或智询洞察。 |

智询洞察读取当前快照并在本机计算。数据更新后重新打开应用，查看新快照中的统计结果。

## 更新数据与排查

1. 退出程序，备份安装目录内 `resources/zhixun-hr-profile/data/engine` 与用户标签工作库。
2. 在原位置更新受控的 V1.3 业务库 `hr-data.duckdb`。同一目录的 `hr-profile.duckdb` 必须为空模板。不要把用户的工作库作为模板分发。
3. 重开后核对行政人数和数据批次。批次变化后原有结果不会跨批展示，需要重新验证与运行。文件异常时检查[双库说明](local-data.md)和本机读写权限。

使用操作系统权限限制文件访问范围。正式安装包需另行构建和验收。

## 为开发者构建

在公共插件仓库的 `plugins/zx-hr-profile` 目录，使用 Node.js 24.9+ 和已有的离线 npm 缓存，执行以下命令。

```powershell
npm.cmd ci --offline
npm.cmd run typecheck
npm.cmd test
npm.cmd run pack:release
```

`release/zx-hr-profile-1.0.3.tgz` 是装入兼容智询宿主的插件归档。构建自包含 Windows 包时，准备[兼容的双库文件和本机运行环境](local-data.md)，在已固定本版本归档摘要的配套智询桌面 RC2 仓库根目录执行以下命令。

```powershell
pnpm.cmd run package:desktop:win:x64:pilot --hr-local-data
```

打包命令报告 `Windows development candidate` 目录。候选安装程序位于该目录的 `desktop\DCE SUPER HARNESS.exe`。将安装包交给其他用户之前，使用隔离 Windows 配置验收首次启动、花名册、组织和员工画像，以及退出后的数据完整性。
