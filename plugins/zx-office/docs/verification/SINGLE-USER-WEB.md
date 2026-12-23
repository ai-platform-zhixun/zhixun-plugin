# 0.30.18 单用户 Web 开发验收

[部署设计及命令](../architecture/SINGLE-USER-WEB.md) · P07、P09、U01 · K184 至 K187、H086。2026-12-23 至 24 日，开发候选。正式预装保持 0.21.8。Windows x64 登录会话、Ubuntu WSL x64、Node 24.22.2、Chrome 159。主站为 ai-web fb22d56 的实际构建，DSH 子模块 9c4c950，官方清单树 9b84a48。验收装入真实 Web 插件，使用简化内核、模拟 Java 身份和隔离的 DSH 服务，覆盖合成数据与模型。未在正式企业主站发布授权接口。

| 对象 | 执行与证据 |
| --- | --- |
| Web 宿主 | 在 zhixun-web/zhixun 执行 npm.cmd run verify:dsh、npm.cmd test（582 通过）、npm.cmd run typecheck、npm.cmd run build，退出码均为 0。工作分支 feat/office-history-web，旧 verify-baselines.ts 要求 release-0.0.1，分支检查不通过。 |
| 构建 | npm.cmd run pack:all 验证桌面与 Web 面板一致、三份渲染资源 71 + 210 + 18 + 4 一致。表格源 dbb4c7d0。Windows Electron 43.8.10、Linux Electron 44.7.0 随各自归档提供。分别在 Windows 和 WSL 执行 node tests/deploy-bundle.mjs，真实离线安装通过。替换包和重复安装拒绝测试见 tests/office-deploy.test.mjs。 |
| 单元 | 构建中途的首轮 7 项失败涉及还未生成的编辑器文件和运行中的构建进程。构建退出后 npm.cmd test 447 通过，2 项 Linux 专项跳过。WSL 使用已配置的 Electron 和本轮 engine 根目录重跑 linux-runtime、web-working-file、web-platform、office-deploy 四组，共 27 通过，含上述两项。 |
| Windows 原生 Web | npm.cmd run verify:web -- --windows。首次缺少 OpenSSL 默认配置，配置当前会话 OPENSSL_CONF 后重跑。三个编辑器上传、编辑、保存、会话、三项合成工具写入、外部改稿保护、跨服务重启重开、撤权断开三路连接均通过。进程独立检查确认匿名访问返回 401，停用后端口可重新绑定。 |
| Windows 专项 | --windows 分别追加 --save-as、--deliveries、--recoveries。另存取消、冲突、失败重试、保留原件、成果卡与转入、原生草稿轮换、服务重启、突然关页后恢复并继续编辑均通过。 |
| 授权自然到期 | npm.cmd run verify:web -- --standalone 与附加 --windows 的对应命令，均验证无模型编辑、拒绝越权、到期关闭三路连接。 |
| 桌面与 Linux | npm.cmd run verify:dual 退出码 0。桌面离线包启动三类编辑器、MCP 关闭、首页与模板、技能注册和释放通过。Linux 托管三类编辑保存、成果转入、另存、草稿恢复和突然关页后继续通过。桌面与 Web 技能目录分别为 5、5、7 项且绑定一致。最终归档复核通过。 |
| 兼容性 | --windows --office 由 Microsoft Word、Excel 和 PowerPoint 16.0 只读回读手工、工具和合并产物共七项。内容和原件摘要均通过。 |
| 工程核对 | node --test ../../tests/office-migration.test.mjs 四项通过。两份桌面目录 62 个主项和 570 条明细一致，分别复核 K184 至 K187 及 H086 源码。底座未变。并行记忆模块调整期间 F297 定位词曾不匹配。RC2 最后重跑 verify-ledger.ts --compare 通过，分别核对 652 和 607 条桌面路径、116 条 Web 补丁路径、908 条关联。 |
| 现场边界 | Windows Server Session 0、无人登录开机、远程注销、企业权限和实际 Linux 主站联调未验收。无打印、多人隔离或线上部署变更。 |

公共插件功能提交 900fbd3 对应 zhixun-desktop 的 6d5c520ec 增量台账，分支均为 feat/office-dual-host。

完整日志仅保存在本机 .evidence/office-dual-runtime，前缀 0.30.18-。部分旧用例在 Windows 重启后仍输出 Linux 字样，以实际平台、解包路径和宿主关闭记录为准。验收使用当前工作区，含原有未提交的 Word 和清理修改。比较清单绑定本地构建输入，不能与同版本其他归档混用。
