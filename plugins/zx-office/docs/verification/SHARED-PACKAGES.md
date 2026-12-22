# zx-office 双端对照记录

## 0.30.1 共用面板与单人编辑

2026-12-22 已做开发回归，未发布。原 0.30.0 的单连接限制、独立 Web 面板与个人模板限制已被本节替代。正式预装保持 0.21.8。详见[范围与部署](../architecture/SHARED-PACKAGES.md)。

| 范围 | 已核对行为 | 本机记录 |
| --- | --- | --- |
| 构建与版本 | pack:all 用一个版本生成归档，按两端 DSH 源码兼容性判断验证本端通过和错端拒绝。排除包装中唯一的宿主布尔值后，主面板摘要相同。Word 71、Excel 210、PPT 18、Web 预加载 4 个文件的相对路径与内容全部一致，另有 5 个内置技能文件相同 | 031-build.log、交付比较报告 |
| 自动回归 | Windows Node 24 测试 344 项通过，两个 Linux 条件项另跑。WSL Ubuntu x64 的运行时、登录授权及连接测试 15 项全部通过，含进程退出释放端口和启动失败清理。公共仓库迁移约束 4 项通过 | 031-test-final.log、031-wsl.log |
| Windows | Electron 离线安装环境可加载三个编辑器，MCP 关闭。原生 Word 合成合同保存，Excel 插行后公式位移及重开，PPT 可编辑 XML、备注和最近记录通过 | 031-portable.log、031-native-single.log、031-native-sheets.log、031-native-slides.log |
| Windows 整机 | 单独使用 paired/zx-office-0.30.1 目录，插件进入整机时摘要和本轮桌面包完全一致。离线包的 Office 转 PDF、图像、重算通过，试点版按宿主限制拒绝员工 CLI 安装。未签名安装包启动后，引导、五个办公场景、抽屉进入、合成 DOCX、未保存保护、落盘、重开通过。受测编辑器无非回环 HTTP 请求。已清理中间构建与测试目录 | 031-pilot-archive.log、031-pilot.log、031-desktop.log |
| DSH Web | 在临时目录从本地 tgz 离线安装，按导出路径加载，核对 React 18.3.1。Chrome 159 经 HTTPS 和 WSS 连 WSL Ubuntu，隔离身份，Linux Electron 44.7.0。三种格式分别上传、手改、回首页继续、取消新建、保存、下载并解开 OOXML 核对，原件字节未变。重启服务后读取正文、公式和备注。另测三份同时未保存，逆序切回内容保留、逐份保存。同类额外连接拒绝。三个内置技能目录及个人模板建稿写入和保存通过 | 031-dual-b.log、0.30.1-web-home-dark.png、0.30.1-web-home-light.png |
| 边界 | 1024 深色、1366 浅色首页已查看。Excel 用验收钩子写公式，未覆盖全部键盘和格式命令。Web 从浏览器上传，保存工作副本，下载副本前先保存，无法等同系统另存、文件占用和本地文件变更监测。重启只证明已保存文件可读。未覆盖 Chrome 86 实机、企业身份与撤权、正式市场、真实模型、员工技能、聊天附件与成果卡、全局历史、打印、异常草稿恢复、多用户和内网 Office 兼容 | 未验收项不能判定一致 |

同一工作树有同时开发的 Word 段落变更。开发归档包含当时的本机编译输入，版本号不足以复现二进制。此次依据 release/paired/0.30.1 下的独立副本核对，执行 npm.cmd run verify:dual -- --paired。原始记录在 .evidence/office-dual-runtime。提交范围排除并行改动，不上传模板、归档、测试资料或凭据。

- 未签名桌面整机 DCE SUPER HARNESS.exe 的 SHA-256 为 77ad166b9964e171cb7d86fb192ed757c7c416be8faf8cda4d50edb456f7de35
- 桌面 SHA-256 为 a123ec228d63467a51c4d56b60a13d14604810111747a811e87fa5d1bd6a6d83
- Web SHA-256 为 b218dfe5b17fcc94e27bf151f4fd1b25de9ffc0a662f968e4db3e771c5f06bdc
- Linux SHA-256 为 72d53c2a185ca41b0a7aed3701ad65327865f8b16ec0a9690aeddadcb8f9bec9

## 0.30.0 历史对照记录

2026-12-22。本轮结论为共用工程与三类文件的手工编辑主流程在开发环境成立。没有证据证明全部功能等价。详见[范围与部署边界](../architecture/SHARED-PACKAGES.md)。证据留在本机 .evidence/office-dual-runtime 下，文件名列于表中。

| 项目 | 已实际核对 | 证据与边界 |
| --- | --- | --- |
| 工程迁移 | 迁移前列出的 490 个路径均在公共工程；桌面联接解析到同一目录 | 本机审查记录 office-migration-20261222 保留清单与恢复副本，Git 排除模板及验收数据 |
| 基线和测试 | Windows Node 24.22.2，原 335 项通过，迁移后 338 项通过、2 项 Linux 环境条件跳过。WSL Ubuntu x64 Linux 专项 6 项通过，公共工程迁移测试 2 项通过 | 030-test-final.log、030-wsl.log。重放、伪造来源、非授权用户、路径和插件停用有独立拒绝测试 |
| 宿主 | Web release-0.0.1 c9d271c，子模块 9c4c950，官方 3c8592f，25,980 项校验通过。575 项测试、类型和构建通过 | 030-web-test.log、030-web-verify-dsh.log、030-web-build.log，未修改 Web 仓库或企业身份服务 |
| 桌面 | 0.2.2-rc.5。离线安装、卸载重装、路由释放、会话隔离通过。首页收藏、筛选、搜索、脏文件保护、恢复当前编辑通过 | 030-lifecycle.log 验证原正式包。030-home.log、030-packaged.log 验证候选 |
| Windows 原生编辑 | Word 修改、保存、重开；Excel 插行、公式位移、重开；PPT 备注、另存、重开与原件保护 | 030-single.log、030-sheets.log、030-slides.log。合成样本，不含企业模型 |
| Web 访问与编辑 | Chrome 159.0.8154.108 通过 HTTPS、WSS 在实际 DSH 页面装载插件包，连接 WSL Ubuntu 解包后的引擎。暗色 1024、亮色 1366 宽度首页核对。三种文件均验证新建、导入、修改、取消放弃修改、保存、下载、原件字节相同、最近记录重开 | 030-web-fixed.log、030-web-home-dark.png、030-web-home-light.png。受控测试身份和插件分发。Excel 用测试驱动设置单元格，保存和下载通过真实页面按钮。错误请求预期 401、403、400、400 |
| 文件内容 | 下载后解压核对 Word 正文、Excel 公式、PPT 备注。停止再启动 Linux 服务，三条记录保留，Excel 公式回访通过 | 仅覆盖已保存内容。没有断电或未保存内容恢复保证 |
| 一致性 | 71 个 Word、210 个 Excel、18 个 PPT 渲染器文件、4 个预加载脚本在两端归档逐组比较文件路径与字节摘要 | release/zx-office-0.30.0-comparison.json。桌面和 Linux 的原生程序、启动器、主站适配及系统对话框存在预期差异 |

## 归档核对

npm.cmd run pack:all 在 Windows 构建机完成，日志 030-pack-all-final.log。整机验收定位到最近文件状态更新的时序问题后，保留同一代编辑器输入，重新执行 pack:desktop、pack:web 和 verify-packages。修复后 SHA-256 前 16 位为桌面 11b54f507a07cb63、Web 6c390dd37b335989、Linux 3e4b4468d06775c7。重新读取整包摘要和对照报告一致，Web 浏览器复测直接解包上述产物，Windows 最终客户端及 Host 与本地验收输入逐字节相同，最终 Excel 回归见 030-final-sheets.log。

独立 Windows 初次候选安装包 16980baa273e3bbb 的 Word 回访用例发现，保存进入文件后立刻新建并重开旧文件，编辑区有时仍显示空白页。确认磁盘 DOCX 已保存。原宿主用上一次通知的路径判断文件已经打开，早于编辑器下一次状态通知。通过延后空白状态并重放原路径稳定复现，见 030-race-control2.log。修复后 Word 通过 catalog-open 向编辑器核对实时文件路径，编辑器确认同一文件时保留未保存修改，其他文件继续按原流程打开。回归见 030-race-after.log。测试另行读取保存的 DOCX XML，不通过延时或放宽断言规避回访故障。

整机打包第一次因本机未跟踪基线核对脚本的类型推断失败，给 dependency 增加类型标注后宿主检查与离线打包通过。此并行脚本未纳入迁移提交。正式预装仍固定 0.21.8。

## 修复后整机复验

Windows 未签名测试安装包 SHA-256 为 c89c8840a1868ed2154415473f7e89736dd4a2f2a96e2691a1778099638e5d7d。打包目录中 zx-office 归档的完整 SHA-256 与交付包 11b54f507a07cb6329c2c436c0f25b2629047f177c24470f6d3176570151b291 相同。宿主 10 项构建检查、离线插件安装和移除、Office 格式转换与重算通过。运行 node scripts/desktop-test.mjs --skip-key --single，通过引导、抽屉进入、合成合同、取消放弃修改、磁盘正文和新建后立即重开。另有 76 项针对性回归通过。详见 030-pilot-fixed.log、030-desktop-fixed.log、030-fixed-native.log、030-fixed-portable.log、030-fixed-regression.log。

### 0.30.0 当时的待验收和差异

- Web 仅单用户，一次一个活动编辑窗口。桌面原生路径、跨编辑器并行会话、对话成果卡、文件占用与外部改稿、系统另存为、模型及技能、个人模板写入、打印和崩溃恢复没有完成双端等价验证。Web 仅开放编辑所需的一组通道。不能接入真实企业文件或开放多人。
- Web 依靠主站同源授权入口和独立 Linux 服务。未接通企业 IAM、生产网关及市场正式分发。没有在独立物理 Linux 服务器、Chrome 86、目标 Office 软件或实际内网验收。
- UI 共用 React 18。构建目标 Chrome 86 只约束浏览器入口语法，不能据此推定整个编辑器运行兼容。正式发布、真实身份和生产数据接入均未执行。
