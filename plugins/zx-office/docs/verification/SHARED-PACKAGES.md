# zx-office 双端对照记录

## 0.30.17 独立源码和构建

2026-12-23，[设计与离线输入](../architecture/OFFICE-INDEPENDENT.md)。P07、P09、U01 对应 K169 至 K173 和 H083、H084。基线 0.30.16。单用户开发候选，未发布。原预装 0.21.8 和 F209 不变。

| 项目 | 操作和结果 | 本机证据 |
| --- | --- | --- |
| 隔离打包 | 无 .git、无同级桌面和 Web 检出、无旧研究目录的临时目录。Windows x64 Node 24.22.2、MSVC、WSL Ubuntu。以本地缓存离线安装 1076 个包，配好受控模板和 Cargo 输入。一条 pack:all 构建桌面包、Web 包和 Linux 引擎。隔离构建与工作目录计算出的最终输入摘要一致。 | independent-setup2、independent-isofinal |
| 归档对照 | 先验证 0.30.16 和 0.30.17 的六份归档摘要。运行 node tests/compare-office-migration.mjs，主面板去除平台常量后相同。Word 71、Excel 210、PPT 18、浏览器预加载 4，按文件路径与内容逐项汇总，全部与旧版一致。Windows 和 Linux 表格程序对同一份源码独立编译。 | independent-parity、comparison.json |
| 表格 | 浏览器执行 tests/browser-sheet-check.mjs。归档内两个程序对同一份文件将过时公式缓存纠正为 15，改值后算出 27，前导零、布尔、错误及原件保留正常。 | independent-sheet、independent-pair |
| 自动化 | Windows 425 通过，运行时退出释放端口和启动失败清理限 Linux。Ubuntu 指定真实 Linux 引擎与 Electron 44.7.0 后 63 通过，覆盖两项跳过项。公共工程迁移 4 通过。 | independent-unit、independent-linux、independent-migration |
| 宿主和文件 | 桌面 0.2.2-rc.5 与 Web 0.3.0-rc.2 拒绝错包，深浅主题首页几何差异均为零。三类文档的合成任务和技能、重开、另存、失败重试、关页与重启恢复通过。Microsoft Office 16.0 只读回读成功。Web 采用 ai-web fb22d56、简化工作台内核和模拟 Java，连接实际 WSL Ubuntu 文件服务。无模型独立模式和缺少 deflate-raw 时的手工导入、未授权请求拒绝、授权自然到期关闭连接通过。 | independent-web、independent-dual、independent-standalone |

**证据边界**　候选包保留本机同期 Word 改动。迁移提交排除先前工作区的 22 项修改与新文件，单独检出该提交未必能逐字节还原此候选。第三方声明已随引擎提供，工具扫描报告部分 npm 包未附独立许可文件，发布前仍须复核。同一源码的不同构建不保证归档时间戳、原生编译结果逐字节一致。没有提交企业模板、验收样本、缓存或交付包。正式 DSH 主站与 Java 身份、真实企业模型、独立 Linux 主机、Chrome 86 和生产环境另验。打印按要求排除。

- zx-office-0.30.17.tgz SHA-256 04a09844cfa4045c21fa5686abeff1c46ffc252026ecee48059ed5eb161988b8
- zx-office-0.30.17-web.tgz SHA-256 8409b31390dbdeec8d7308a403df4ee30735be43d408ee10ce4059a6ea61cc92
- zx-office-engine-0.30.17-linux-x64.tar.gz SHA-256 999d72ba3d2251a6374bb8ed9ae4df9bf0f123d1bb8081d7f58f8e8b35350f2c
- inputSha256 ab222348f96f949b176389171f476f8c915887d42d35e2431d08479ed6f9b92d

## 0.30.16 表格双端同源构建与单用户试用

2026-12-23，[设计和构建范围](../architecture/SHARED-PACKAGES.md#excel-原生引擎同源构建)。K162 至 K168、H081 和 H082 对应 P07、P09、U01。单用户候选，未发布。打印不在当前验收范围。

**更正此前 Web 验收口径**　主站使用 ai-web fb22d56 构建页面，浏览器实际安装 Web 包并连接 WSL Ubuntu 的 Linux 进程。tests/fixtures/chat-workbench-server.mjs 提供测试身份和 Java 接口替身，tests/fixtures/workbench-http-kernel.mjs 使用部分真实 DSH 模块及空的 ui-layout、ui-renderer。直接打开指定工作台。此前所称 Web 主站或宿主测试均限于此环境。完整 DSH 界面、入口和分配、企业身份、普通 Java 会话续写、复杂附件、Chrome 86 及独立内网 Linux 待验收。

| 核对对象 | 实测结果 | 本机记录 |
| --- | --- | --- |
| 单命令打包 | Node 24、Windows 和 WSL Ubuntu，npm.cmd run pack:all 离线编译两份 Rust 程序。两端源码摘要一致，复核归档内程序及技能、渲染器、预加载和面板 | 046-build |
| 直接程序测试 | node tests/xlsx-pair.mjs 调用两个归档程序。文本 00123 保留，公式过期缓存 999 重算为 15，输入由 5 改为 9 后变为 27。布尔值和除零错误一致，原件未变 | 046-pair |
| 试用 | Chrome 159 独立窗口的 0.30.15 已进入工作台，后续关闭。0.30.16 使用 --smoke 复核测试页载入，上传 DOCX、下载副本与字节一致，回收测试资料 | 046-preview、046-trial |
| 双端回归 | verify:dual -- --office 通过。两端主面板、303 个渲染及预加载资源与上版一致，5 份技能一致。实际编辑、保存、另存、授权拒绝、断线只读、Linux 重启与关闭标签页恢复、Office 16.0 只读回验通过。使用的内核与身份范围见上文 | 046-dual |
| 自动化 | Windows 419 项通过、平台限定跳过 2 项，Ubuntu 63 项通过，迁移 4 项通过 | 046-unit、046-linux、046-migration |

单人 Windows 正式预装 0.21.8、整机测试版 0.30.3 未变。安装包包含并行 Word 开发内容，本轮提交不包含那些未提交源文件。无新依赖下载或真实企业材料外发。程序摘要用于核对构建结果，不替代运行验收。

- zx-office-0.30.16.tgz SHA-256 b743412fd33ae8c226daf8a8a71f2145fbc172f8fbc219ae85971a9bebe51439
- zx-office-0.30.16-web.tgz SHA-256 1e400317169016cf43e451e34f9aad8f62c795a5fd39461dd996878722a41584
- zx-office-engine-0.30.16-linux-x64.tar.gz SHA-256 6a95f24372a93453ba5aec10d7c93e19bbdcdb95f8ac135e2f8459b8adb92848
- source SHA-256 dbb4c7d044bc19655b6956819de5ab7ba2f4df02b625266baaaefa1579a10350
- windows SHA-256 ebc026b9666fcf3e7ce1fc489dabd63d713512fea410f196432be32c7dd64011
- linux SHA-256 22d8dfcbcaafc84f84ab957c20e5ce41b8e9f47701b51aaef1a554a4099929a8
- 构建输入 SHA-256 291fcd09ef93ad5b60f85f8d7ddfa241d069ddee5ff39676ffb4efe75296dd3c
- 主面板 SHA-256 14624ba0ed2bd675c08402fecbb9a4aede3f20e9a724e9b64f53b8cddfe63cdc

## 0.30.15 单用户 Web 异常恢复

2026-12-23，单用户开发候选，未发布。[设计与构建](../architecture/SHARED-PACKAGES.md#单用户-web-异常恢复)。Windows 运行桌面测试宿主和 Chrome 159，连接 WSL Ubuntu x64，Node 24.22.2，Linux 引擎使用 Electron 44.7.0。主站沿用 ai-web fb22d56，Web DSH 0.3.0-rc.2，桌面 0.2.2-rc.5。合成样本、测试授权、Java 接口替身与模拟模型，未启用 MCP。

| 场景 | 可观察结果 | 本机记录 |
| --- | --- | --- |
| 后续修改一次出两包 | npm.cmd run pack:all 生成同版本的桌面包、Web 包和服务归档。去除唯一宿主标识后两个主面板摘要一致。5 份技能和 303 份渲染器及预加载资源双端相同，4 组资源摘要与 0.30.14 一致 | 045-build |
| 首页双端一致性 | 暗色 744 和浅色 1086 像素宽的内容区，14 个控件的文案、可用性、选中状态、字号、颜色及位置尺寸一致，最大几何偏差 0 CSS 像素。逐像素比较有差异，暗色 5532 / 632400，浅色 11341 / 923100。任一通道差值超过 16 的像素分别为 544 和 643，不宣称截图完全相同 | 045-dual、045-pixels.json |
| 桌面复验 | Windows Word 按 Esc、取消、再打开恢复提示，原件未变化。Excel 强制退出后重启恢复未保存数据和公式 =B1*9。PPT 验证 Esc、明确放弃、选择器恢复、手动保存及原件保护。三类会话回访通过，已编辑文件受到保护 | 045-desktop、045-excel、045-ppt、045-history |
| Linux 中断 | 三个编辑器分别写入 Word 正文、Excel 公式与 PPT 备注。首次独立试验从三次修改完成后等待 29.375 秒观察到全部恢复文件，三份原工作副本摘要未变。重启 Linux 并回到最近文件用时 5.811 秒。三份恢复件均可打开、继续编辑。单次开发机观测，不推算用户收益 | 045-recovery |
| 直接关闭标签页 | 在同一 Linux 进程重开上轮文件，核对 Word、PPT 手动保存已落盘，Excel 放弃的 D4 没有写回。三份文档继续修改，观察到下一次草稿后直接关闭标签页，跳过离开确认。新标签页再次取得授权，出现三份独立副本，核对 Word 新内容、Excel D4 值 904 和演示文稿新备注 | 045-tab |
| 真实办公应用 | 三个 Linux 恢复件分别经 Word、Excel 和 PowerPoint 16.0 只读打开。核对正文、公式及计算值 15、备注，打开前后摘要相同 | 045-recovery |
| 退出处理 | 再次写出定时恢复文件，Word 和 PPT 手动保存，Excel 明确不保存。重新进入只有原有六份文件。无凭据和错误标识分别拒绝为 401 和 403 | 045-recovery |
| 存储与安全 | Windows 416 项通过、2 项平台限定跳过，Ubuntu 60 项、迁移 4 项通过。覆盖服务启动时的遗留目录、迟到写入、失败重试、过期授权和跨文档路径。定向严格类型核查 17 份 TS 文件通过 | 045-unit、045-linux、045-migration |
| 双端业务流程 | npm.cmd run verify:dual -- --office 通过，验收前后归档一致，两端拒绝装错包，技能目录与绑定分别 5、5、7 项一致。模拟模型会话、材料预览、工具写入、外部修改、断线只读、重启、主站成果与回答转入、另存和授权释放。另有手动、工具和合并七份输出以及另存三份经 Office 16.0 核对 | 045-dual |
| 独立服务 | 不启用模型宿主且关闭浏览器原生 deflate-raw，三种编辑器通过重开、断线只读、权限拒绝及再进入。恢复文件浏览器专项用托管模式 | 045-standalone |

### 一致性边界

- 源码、构建与交互共用。桌面端仍通过原生文件对话框和本机文件操作，Web 上传后编辑 Linux 工作副本，下载或另存到本机。后续保存写入工作副本。
- 崩溃保护沿用原有约 30 秒定时机制。Web 在最近文件增加独立恢复件，保留原工作副本，桌面沿用原生恢复询问。最后一次成功写入之后的输入可能丢失。未模拟主机断电和磁盘损坏。
- 暂无普通 Java 聊天在编辑器中原会话续写的完整验证。复杂附件、Chrome 86 真机、独立内网 Linux 与企业身份仍待验收。Web 未转发桌面打印和打印机枚举请求，不能据此推定系统打印一致。现有正式预装 0.21.8 和整机测试版 0.30.3 未变。
- 当前本地构建包含并行 Word 开发改动，Git 仅备份本轮改动。重新构建相同摘要需相同工作树与离线引擎、模板等输入。未上传安装包和私有材料。

- zx-office-0.30.15.tgz SHA-256 789841245ae84eeb04bfb9d109e9630c0f35e6777a810eed4913850e05730bc5
- zx-office-0.30.15-web.tgz SHA-256 d6dfb2b4b575fed63b2bcf8c28486c16f894a87171af104dd6b269696257b3f9
- zx-office-engine-0.30.15-linux-x64.tar.gz SHA-256 15a89a05b41ae44f68e7f13a1f8d31572340d56b7655e1096624f0950412482e
- 构建输入 SHA-256 42436372a04460511bfced5c28847ff71c041e4db63f3266204e229a26d7e6ee
- 主面板 SHA-256 14624ba0ed2bd675c08402fecbb9a4aede3f20e9a724e9b64f53b8cddfe63cdc

## 0.30.14 单用户 Web 另存为

2026-12-23，单用户开发候选，未发布。[设计](../architecture/SHARED-PACKAGES.md#单用户-web-另存为)。配套 ai-web feat/office-history-web 分支 fb22d56，基于 c9d271c。Web DSH 0.3.0-rc.2，桌面 0.2.2-rc.5。Windows、Node 24.22.2、Chrome 159、WSL Ubuntu x64，使用合成文件、模拟登录、Java 接口替身与模拟模型。MCP 关闭。

| 验收范围 | 结果 | 本机证据 |
| --- | --- | --- |
| 构建与自动化 | pack:all 同源构建，5 份技能和 303 份渲染及预加载资源逐项比对，与 0.30.13 四组资源摘要相同。Windows 411 项通过，跳过 2 项 Linux 特定用例。Ubuntu 55 项及迁移 4 项通过。17 份相关 TS 文件定向类型核对通过，popover 采用现有 React 18 的 canary 类型声明 | 044-build、044-unit-final、044-linux-final、044-migration |
| Windows 真实选择器 | 隔离的 Chrome 进程打开实际 Web 插件，连接 WSL 服务。Word、Excel、PPT 输入内容，先取消系统另存再确认。核对取消时无新文件且仍未保存。三种新副本分别与本机新文件摘要相同。继续编辑、保存后原件、原工作副本和新副本初始快照不变，只有新工作副本更新。实际 Windows 对话框由本机脚本选择测试路径 | 044-system |
| 实际办公软件 | 上述本机三份输出经 Microsoft Office 16.0 只读核对正文、公式与计算结果、演示备注，打开前后摘要相同。另有手工、工具、合并七份文件在常规回归中通过 | 044-system、044-dual |
| 取消与恢复 | 浏览器私有文件系统替代本机位置，使用真实写入流。拒绝无授权、错误目标、非法路径和已有名称。检查 Word 新建前二次取消与另存后新建、Excel 干净文件重新另存、PPT 本机写入拒绝后通过下载重试。隐藏选择能力复查取消。宽 1024 深色和 1366 浅色检查对话框 | 044-save-as、044-switch、save-as-docs.png、save-as-sheets.png |
| 桌面保护 | Windows Word 在编辑期间收到外部改稿，保留修改并通过原生另存后载入外部新版本，核对旧稿副本包含人工编辑、外部文件未被覆盖 | 044-disk、retained-1797974866997.docx |
| 服务器失败处理 | 模拟存储失败，保留未提交的编辑字节和原文件。旧请求不能取消其他请求，重新另存可用。已撤销权限不能提交。重启恢复文件会话、冲突保护和释放授权另验 | 044-unit-final、044-linux-final、044-dual |

完整 verify:dual -- --office 通过。主站与桌面深浅主题首页各 14 项最大差值均为 0。Word、Excel、PPT 运行时技能及绑定逐项相同。常规自动化使用浏览器私有目录中的写入流验证本机副本，另用 --save-as --system-picker --office 单独验证实际 Chrome 和系统窗口。

初次系统选择器探针只在 Chrome 主进程里找窗口。实际窗口是专属 UtilWin 子进程持有的后代窗口。确认父进程、程序、测试标记及控件所属后，使用临时目录完成实际回读。拒绝同名请求返回 409，后续清理未知请求返回 400，原件和当前编辑状态不变。

**仍有差异**　另存后工作台写新工作副本，可手动保存本机副本，未建立持续本机写入权限。未验证选择已有本机文件的系统覆盖分支。原 Java 聊天接续、复杂附件、异常退出恢复、打印、Chrome 86 实机、独立内网 Linux 和真实企业身份仍待核对。本版未调用外部模型。候选包包含并行 Word 修改，其源码未纳入本次提交。整机测试版 0.30.3 和正式预装 0.21.8 未变。

- zx-office-0.30.14.tgz SHA-256 335ad489206a63188cce06352977671bd8d1ffe81a540d70915bc077f524c7a9
- zx-office-0.30.14-web.tgz SHA-256 b845151639d90b41e6d2bbdae92ba61af071d45d40c6f14ba798941d2054def2
- zx-office-engine-0.30.14-linux-x64.tar.gz SHA-256 68197008e383e7d471f3f385e7455d3d608f625a51670fd8c2608c2b22e10aec
- 构建输入 SHA-256 ec005b9dacf0a33d66ab01322ee67bb984a918555b686d886e9f7ee029793f12
- 主面板 SHA-256 6a9dbcdda1196c44a86ad1ac2c7356f41175614cda2ddd1f2b80e0ba6647cfde

## 0.30.13 回答转入与双端预填

2026-12-23，单用户开发候选，未发布。[设计](../architecture/SHARED-PACKAGES.md#回答内容转入文档工作台)。配套 ai-web feat/office-history-web 分支 fb22d56，基于 c9d271c。Web DSH 0.3.0-rc.2，桌面 0.2.2-rc.5。Windows、Node 24.22.2、Chrome 159、WSL Ubuntu x64。隔离账号、Java 接口替身、合成材料和模拟模型，MCP 关闭。

| 验收范围 | 结果 | 本机证据 |
| --- | --- | --- |
| 源码和命令 | 两端共用 replyCommand，Word 限十万字，表格和演示限一万五千字。Windows 406 项通过，跳过 2 项 Linux 特定用例。Ubuntu 50 项通过，迁移 4 项通过。14 份关联 TS 源文件定向类型检查通过 | 043-unit、043-linux、043-migration |
| 主站 | verify:dsh 核对 25980 项，构建、类型和 582 项测试通过。当前版本已完成的助手回答可转入，旧插件、中断和用户消息无入口 | 043-web-build、043-web-type、043-web-unit、043-ui |
| Web | 从真实主站回答中选择指定片段，核对选段。超长文字被拒绝，取消和 Esc 未新建文件。使用改写后的文本分别建立草稿和预填两种助手。Word 核对标题与项目符号，先为未保存，随后保存成功。表格和演示逐字对照。三次确认创建三份文件，未看到助手发起写作。检查 1024 深色与 1366 浅色审核框 | 043-replies、reply-dark.png、reply-light.png |
| 桌面 | 在 Electron 测试宿主加载当前插件源码并使用真实编辑器，取消后返回，逐字核对表格和演示预填，检查 Word 草稿中的标题、项目符号和未保存状态。另验打开交付版保留原会话、修改重开、原件保护和三种会话回访 | 043-native-reply、043-sessions |
| 同源打包 | pack:all 生成双包及 Linux 服务，5 份内置技能、303 份渲染和预加载资源一致，与 0.30.12 四组渲染和预加载摘要一致。桌面包与 Web 包面板对照的两种主题各 14 项最大差值为 0 | 043-build、043-dual |

完整 verify:dual -- --office 通过。两宿主互拒错包，三类编辑器的运行时技能及绑定分别为 5、5、7 项，两端逐项相同。三类文件 Linux 重启后恢复会话，模拟外部修改后可独立保存再重新加载。Word、Excel、PowerPoint 16.0 只读复核手工编辑、工具写入和表格合并共七份文件，检查内容和读取前后摘要。该组样本独立于聊天转入场景。见 043-dual。

**尚未等价**　普通 Java 会话无法用插件 prepare 绑定，独立工作台的 Word 助手仍没有接续原会话。用户仍可在原聊天继续提问。Web 保存 Linux 工作副本后下载，本机桌面用系统对话框。复杂附件、崩溃恢复、打印和完整内网场景未逐项证明等价。Chrome 86 实机、独立内网服务器、正式 Java 主站、企业账号和多人均未验。本版未调用外部模型。归档包含并行的 Word 修改，该部分未纳入本次源码备份。桌面整体测试版 0.30.3 与正式预装 0.21.8 保持原样。

- zx-office-0.30.13.tgz SHA-256 429d2fa689848511f9dfd6804987c64ff86f54f4e59470548262c75f47dd8f3f
- zx-office-0.30.13-web.tgz SHA-256 6c83292af85a9811eecfb5030a3ba233dff0977d04d2d4d58e385b4ee790fe12
- zx-office-engine-0.30.13-linux-x64.tar.gz SHA-256 b2972cbe0debdcc86c3579f8ce76902b5d63eb29d6807440bbc1728ad639b56c
- 构建输入 SHA-256 779587a49731b0fece47803012ca5ed5906d3121a9c66a14945d38fe17ae3d09
- 主面板 SHA-256 ad3b93f8347f3379198647248930e3d20a4b416ae8a2886e5489b03e40104a59

## 0.30.12 聊天成果卡与原件保护

2026-12-23，单用户开发候选，未发布。[设计](../architecture/SHARED-PACKAGES.md#聊天成果卡进入文档工作台)。配套 ai-web 分支 feat/office-history-web 的 af9816a，基于 release-0.0.1 c9d271c。Web DSH 0.3.0-rc.2，桌面 0.2.2-rc.5。Windows、Node 24.22.2、Chrome 159、WSL Ubuntu x64。使用隔离测试身份、模拟 Java 接口、模拟模型、合成文件和实际 Web 安装包，MCP 关闭。

| 场景 | 实测行为 | 本机记录 |
| --- | --- | --- |
| 单一源码构建 | pack:all 核对 5 份技能和 303 份渲染与预加载资源，两个包共用同一面板。Windows 405 项通过，跳过 2 项 Linux 用例。Ubuntu 50 项全部通过。迁移 4 项通过。12 份关联 TS 文件定向类型核对通过 | 042-build、042-unit-final、042-linux、042-migration |
| Web 主站 | verify:dsh 核对 25980 项，构建、类型检查及 581 项测试通过。目录多目标、混装、运行模式、过大文件、导航变化、配置变化、注销和异步激活均有测试 | 042-web-build-icon、042-web-type-icon、042-web-unit-final |
| Word 成果 | Windows 原生打开副本保留原会话，修改两段后重开，原件未变。Web 1024 深色普通聊天点击 DOCX，写入并保存，回访继续修改版，另开交付版，校验副本标识与原字节。Web 编辑器未接续 Java 原会话 | 042-desktop、042-visit、042-dirty |
| 工作台聊天 | Web 1366 浅色，点击 XLSX 和 PPTX，写入公式与备注后保存并比对原件。点击 Markdown，Word 草稿包含合成正文。从侧栏返回聊天再次点击，提示先保存且段落仍在，随后保存成功 | 042-dirty |
| 数据保护 | 无授权、伪造标识、无效 OOXML 依次返回 401、400、400。独立服务测试自然到期、断线只读和浏览器无原生 deflate-raw 的场景 | 042-dirty、042-standalone |

verify:dual -- --office 通过，包含离线安装、错包拒绝及聊天卡专项。首页深色宽 744、浅色宽 1086 的 14 项测量最大差值均为 0。Word、Excel、PPT 两端运行时技能目录与绑定分别为 5、5、7 项，逐项相同。与 0.30.11 对比，四组编辑器渲染和预加载资源的 SHA-256 均未变化。三类文件的外部修改、独立保存和重新加载通过。Microsoft Office 16.0 只读复核七份手工编辑、工具写入和表格合并文件，内容符合预期且读后摘要未变。聊天卡专项另用编辑器和原件字节核对。见 042-dual。

第一次单测在桌面引擎尚未构建时启动，6 项缺少生成文件。引擎就绪后复测，完整构建后再测，见 042-unit、042-unit-built、042-unit-final。

未验证生产 Java、真实员工账号、独立内网 Linux 服务器、Chrome 86 实机或多人。Word 原聊天接续、系统另存和复杂附件仍有差异。未在本版发送外部模型请求。候选包包含构建时并行的 Word 编辑改动，未将该任务的源码纳入本次提交。整机测试版 0.30.3 和正式预装 0.21.8 不变。

- zx-office-0.30.12.tgz SHA-256 80c2105325f3dccd5f8e4735017e884cd0cf4e6de8f58af42d9940fb818e140f
- zx-office-0.30.12-web.tgz SHA-256 b00890563e70686ffe9f66de5b2e20050a1a7e9332ddff2bec3d7e29d9e3d6c9
- zx-office-engine-0.30.12-linux-x64.tar.gz SHA-256 5e7aed3a9eda6f746183ceddafee5e4edfe63d201030f43cdc852cdb14229582
- 构建输入 SHA-256 841d6944dcc110d6477db7968c7b34d961c9a9792f01fe17d87f9fa4aacc4ab6
- 主面板 SHA-256 c0db179d9e24081578b71034cf3d8c566be6602cc5b425a7204581221b7b4911

## 0.30.11 主站历史会话回访

2026-12-23，开发候选，未发布。[设计和兼容边界](../architecture/SHARED-PACKAGES.md#主站会话回访)。主站 ai-web 的 feat/office-history-web 分支 10e1ac4（验收记录 f3f7da7），基于 c9d271c。Web DSH 0.3.0-rc.2 和桌面 0.2.2-rc.5。Windows、Node 24.22.2、Chrome 159、WSL Ubuntu x64，MCP 关闭。使用合成文件、模拟身份、模拟模型与隔离的合成会话宿主。重启回访时宿主在验收临时目录保存合成会话，测试结束后清理。文档工作台使用正式的文件索引、项目日志及 Word 会话关联。

| 验收项 | 实测 | 本机证据 |
| --- | --- | --- |
| 共同构建 | pack:all、迁移 4 项、Windows 404 项与 Ubuntu 49 项通过。Windows 跳过的两项 Linux 特有用例在 Ubuntu 通过。5 份技能和 303 份渲染及预加载资源双端一致。与 0.30.10 对比，四组渲染及预加载资源的摘要均未变化 | 041-build-grant.log、041-unit-grant.log、041-linux-grant.log、041-migration.log |
| 主站 | verify:dsh 25980 项、构建、577 项自动化测试和类型检查通过。主站来源变更、取消、卸载、账号实例隔离由自动化测试验证 | 041-web-build-final.log、041-web-tests-final.log、041-web-types-final.log |
| 桌面 | 原生成果 DOCX 打开副本并保留原对话，未保存内容不能被历史替换。按回复找到 Excel 和 PPT 文件，分别恢复两轮记录 | 041-desktop-grant.log |
| 主站侧栏 | 从可见侧栏搜索 Word 文件名、表格和演示消息正文，逐个点击，核对工作副本标识、编辑器及助手回复。Linux 重启后验证三类回访。宽 1120 的深色侧栏和宽 1366 的浅色侧栏查看长标题，单行省略且文件上下文独立显示 | 041-dual-grant.log、host-search-docs.png、host-search-sheets.png、host-search-slides.png |
| 未保存保护 | 新建三份文件并分别输入，搜索并试图打开此前的文件。逐一提示先保存，随后逐一进入原编辑器，核对未保存数据。Word、Excel、PPT 共七份手改、工具和合并文件通过 Office 16.0 只读复验 | 041-dual-grant.log |
| 访问控制 | 缺少凭据与撤权后请求均返回 401。伪造标识、空查询及无模型独立服务请求返回 403。自然到期后再次拒绝，无原生 deflate-raw 时独立服务仍可手工合并。冒用其他文件、失效的 Word 关联、工具输出排除和查询取消另有单测 | 041-dual-grant.log、041-standalone-grant.log、041-unit-grant.log、041-verified-grant.log |

首次测试在被覆盖的主站侧栏查找输入框。确认独立主页也渲染了侧栏，改为传递同一个登记表并操作实际可见的一份。首次打开 Word 后，测试应先回 Word 工作台，再切办公首页。诊断见 041-visit 至 041-visit-f，复测见 041-visit-g、041-visit-h。首次 Ubuntu 历史测试误用了 Windows 版 esbuild，改为 Node 直接导入引擎类型化源码，原记录为 041-linux.log。新增服务接口的负向验证包含撤权、到期、未授权、跨文件和过期记录。

独立服务首次到期检查失败。连接已关闭且文件、历史请求均返回 401，一张待消费票据的兑换仍返回 200，见 041-standalone.log。该次未记录两端精确时钟差。另用受控时钟复现了缩短授权后旧票据延长截止时间和延迟关闭的风险，见 041-grant-red.log。修复后，同一次访问在服务内以最早获准的截止时间为限，定时关闭或撤权立即封闭尚未消费的票据。5 项授权测试通过，见 041-grant-green.log。双端与独立服务重新打包实测，授权缩短前后各签一张未使用票据，到期和撤权后分别重新校验均返回 403。单进程的截止与撤销表不保证重启后的实时撤权。

未验证真实员工账号切换、生产 Java 主站、正式 Linux 服务和 Chrome 86 实机。Web 普通聊天成果卡、复杂附件与系统级文件功能仍有差异。未在本版另发外部模型请求。归档包含构建时并行的 Word 编辑改动，该任务未随本次提交备份。整机测试版 0.30.3 和正式预装 0.21.8 不变。

- zx-office-0.30.11.tgz SHA-256 7b3201f47ab7b63a372089942f8cbf5d29ce25ce98abb9b0e966bf02abca61f9
- zx-office-0.30.11-web.tgz SHA-256 14fc1fde7a6b35817c1daf6a51e88e7a306829108df6bb94ac4a4205c63dae1b
- zx-office-engine-0.30.11-linux-x64.tar.gz SHA-256 4f265387ffcf2d881c24d1d3a48d652976edfa23507c5312f51baed632e90d82
- 构建输入 SHA-256 1cc506f4e3af3a7d654b005b98fa58cc4129d813dc67cc36d51966d0564587c5
- 主面板 SHA-256 06df7d67674a3f1faff75a6a6c90fb54e31d81c52f99372bbf419e77e881aec4

## 0.30.10 旧浏览器解压能力与桌面回归

2026-12-23，开发候选，未发布。Node 24.22.2，Windows x64 DSH 0.2.2-rc.5，Web c9d271c、DSH 0.3.0-rc.2，Chrome 159 连接 WSL Ubuntu x64 单用户服务。沿用隔离测试身份和合成材料，MCP 关闭。[现行设计](../architecture/SHARED-PACKAGES.md#浏览器解压兼容)。

| 核对项 | 结果 | 本机证据 |
| --- | --- | --- |
| 复现与边界 | 禁用原生 deflate-raw 后旧代码无法读取压缩工作簿。改动后原生与兼容模式各通过 8 项流式检查和 23 项附件检查。声明超限和声明 1 字节却解出 1 MiB 都被拒绝。取消后无页面错误，未观察到外部请求 | 040-red.log、040-browser.log |
| 压缩流 | 与 zlib 对照 9 种长度、3 种压缩级别，跨 32 KiB 与 64 KiB 边界。截断、空输入、错误数据、尾随第二段压缩流均拒绝 | 040-stream-test.log |
| 同源构建 | 迁移 4 项。Windows 400 项通过，跳过 engineExitReleasesPort 和 startLinuxOfficeFailurePathsCleanUp，二者均在 Ubuntu 42 项中通过。两端主面板排除宿主标识后一致，5 份内置技能及 303 份渲染和预加载文件相同 | 040-migration.log、040-unit.log、040-linux.log、040-build.log |
| 跨版本 | 相比 0.30.9，主面板代码、Word 71 份、Excel 210 份、PPT 18 份渲染文件均未变化。三个独立预加载文件不变，只有 Web 公共 client.js 增加 18726 字节前置脚本，原文逐字节保留 | 两版 comparison.json、040-renderers.log |
| 双端回归 | 浅色和深色首页各 14 个元素最大几何偏差 0 CSS 像素。三类文件通过编辑、工具写入、外部改稿保护、断连只读、保存下载和 Linux 重启复核。Office 16.0 对三类手动文件和工具文件及一份合并工作簿只读复核。技能目录和绑定分别 5、5、7 项相同，两端拒绝装错包 | 040-dual.log |
| 独立服务 | 缺少原生 deflate-raw 时，实际安装的 Web 包完成无模型手动导入、两张独立工作表及重算值复核。验收后重新核对两包和 Linux 服务摘要 | 040-standalone.log、040-verified.log |
| 托管服务 | 禁用原生 deflate-raw 后，合成模型下 Word 材料与引用、Excel 核对合并、PPT 的 DOCX 和 PPTX 文本与备注均通过。此处仅模拟原始 DEFLATE 能力缺失 | 040-hosted-compat.log |

本版未调用外部模型，真实模型独立专项见 0.30.9 的首轮失败和复测记录。未在真实 Chrome 86 或正式企业主站及 Linux 服务器验收。全局历史、成果卡、复杂附件及系统级文件行为仍有差异。包内包含构建时并行的 Word 改动，该部分未纳入本次提交。整机测试记录仍为 0.30.3，正式预装为 0.21.8。

- zx-office-0.30.10.tgz SHA-256 6496c55f23c741f6e1809d387a52a9be4273b064ae009b8bff7ac3434e77a04e
- zx-office-0.30.10-web.tgz SHA-256 8301aeb22dad93654734f0bb972465bc4a7b18e62f71b4ed8c3bf6d73e0eb69a
- zx-office-engine-0.30.10-linux-x64.tar.gz SHA-256 2f3af6a0b2c79af2952c5eb32a3d87ed2012f37c97a9e3c0e327d5bcb09ec691
- 构建输入 SHA-256 94caa85dd9ea7a7f0a2fe3a0848f50c45f2e33345c55d253fabde0244572ddf8
- 主面板 SHA-256 599e849f07aad879895676713383f9b77080adb5650cd550b2b7cccaca79f74e

## 0.30.9 Excel 本机多附件核对与合并

2026-12-23，开发候选，未发布。[现行设计与限额](../architecture/SHARED-PACKAGES.md#excel-本机附件的核对与合并)。Windows x64、Node 24.22.2、DSH 桌面 0.2.2-rc.5。Web 端为 c9d271c、DSH 0.3.0-rc.2，Chrome 159 连接 WSL Ubuntu x64。日志和局部截图存放在本机 .evidence/office-dual-runtime。

两端使用同一批合成 XLSX，第一份金额应由公式计算为 21，文件缓存故意写成 7031。基准表和复核表各两条，编号为 001 和 002，第二条金额分别为 7 和 9。本机模拟模型只请求现有工具。比较时不得写入，合并必须等明确指令。用文件标识和完整字节检查请求，核对比对结果和来源列。真实模型专项仅使用单独的固定合成写入，不提供附件。

| 场景 | 实测结果 | 证据 |
| --- | --- | --- |
| 浏览器计算和权限 | 21 个检查通过，含跨表求和、损坏与隐藏表拒绝、清除未完成批次、重复文件、上限、编号和旧缓存。访问路径和无效标识被拒绝。无外部请求 | 039-browser.log、039-browser-d.log |
| 编译与迁移 | 表格读取、计算、预览和会话模块分别用 React 18 和 19 类型严格检查。表格及附件权限 19 项通过，迁移 4 项通过 | 039-rules.log、039-migration.log |
| 双端同一批表格 | 实际 Windows 对话框和 Web 选择器均添加两份合成 XLSX。只读结果一致 1 项、内容不同 1 项，目标原表和公式未变。明确合并后逐个核对四行值、编号和来源。Windows 撤销整批并核对原件字节。Web 下载后重新读表核对每个值，未观察到原件上传。两端新会话均未恢复旧批次 | 039-dual-final.log |
| 界面 | Web 还覆盖拖放、粘贴、移除、重复、同名和错误批次。1366 宽浅色、1024 宽深色的只读预览均显示 001、21 和重算数量 | sheet-source-light.png、sheet-source-dark.png |
| 无模型模式 | 手改参数不能激活助手附件。通过数据功能区的合并工作簿选择两份源表，导入两张独立工作表，下载后复核金额 21 和 9。无助手附件卡 | 039-standalone-final.log |
| 构建和回归 | 最终 pack:all 完成一次性双包和 Linux 引擎构建。主面板排除宿主标识后一致，内置技能 5 项、渲染和预加载文件 303 份一致。Windows 398 项通过，2 项仅 Linux 运行。Ubuntu 专项 42 项通过，包含上述两项 | 039-build-final.log、039-unit-final.log、039-linux-final.log |
| 文件落盘 | 重启后再次打开原工作簿，合并明细仍在。Microsoft Excel 16.0 只读打开下载文件，确认原表 B1 公式和结果、编号 001、21 与 9、来源文件、表名和原行号，关闭后摘要未变。Word、Excel、PowerPoint 的手动和工具文件也完成只读复核 | 039-dual-final.log |
| 真实模型专项 | MiMo 固定合成写入。首轮桌面三类和 Web 表格、演示均有回执并复验 XML。Web Word 工具参数未通过校验，写入被拦截，首轮失败。用原包和同一校验重跑 Web 三类全部通过，Linux 重启后复核工具写入结果。未用真实模型处理附件 | 039-live-final.log、039-live-web-retry.log、039-verify-packages.log |

开发阶段完整编辑器暴露了独立计算样例未覆盖的渲染依赖。改用核心命令和独立工作簿，不调用编辑器界面扩展。旧测试在公式显示但计算值未到达时截取了基线，现先等待 B1 公式和结果 15 都就绪，再核对只读操作前后两者均未变化。诊断和复测见 039-web-c.log、039-web-d.log、039-web-preflight.log、039-web-preflight-b.log。

下列摘要标识本机归档。工作区含另一项并行 Word 开发的改动，未纳入本次提交。整机测试版 0.30.3、正式预装 0.21.8 不变。

- zx-office-0.30.9.tgz SHA-256 c251da9292dd92ff2a66c72f8e1cff4caf251a9c285a69b41eca175ce85ae586
- zx-office-0.30.9-web.tgz SHA-256 1f8c4bbf8cda26ce71858b94d899cbebc147242a41340210f0a9c418055d7414
- zx-office-engine-0.30.9-linux-x64.tar.gz SHA-256 2278473338999517ff284a1b271cf08fbf8371e117377a5cae8ad4688c067789
- 插件构建输入 SHA-256 99fe89a4cf888035a29c212c47fe4a9ad0f19440e5f7f76d53776abb2e1d4758
- 双端面板 SHA-256 599e849f07aad879895676713383f9b77080adb5650cd550b2b7cccaca79f74e

已覆盖常用 XLSX 的本机比对和合并，未覆盖全部 Excel 函数、复杂版式、旧格式、宏、财务与人事专项、真实模型附件问答和正式主站完整历史。Chrome 86 实机及企业 Linux 环境待验。

## 0.30.8 PPT 本机材料与分页工具

2026-12-23，开发候选，未发布。[交互、授权和限制](../architecture/SHARED-PACKAGES.md#ppt-会话中的本机参考材料)。在 Windows x64、Node 24.22.2 和 WSL Ubuntu x64 测试，桌面 DSH 0.2.2-rc.5，Web DSH 0.3.0-rc.2。主站 c9d271c，Chrome 159。以下日志和局部截图位于本机 .evidence/office-dual-runtime。

测试用无企业数据的长 TXT、DOCX 和带备注的单页 PPTX。同一个模拟模型要求 PPT 依次通过 read_attachment 读取 TXT 开头、偏移 24000 之后的内容、Word 正文和演示文稿。只有之前的工具结果出现相应文字，才请求下一段。第四次工具结果必须同时含演示标题和备注。再新建对话检查旧片段。调用真实模型的专项不发送这些附件。

| 核查 | 结果 | 本机证据 |
| --- | --- | --- |
| 路径和依赖 | 初次引入解析器后桌面归档检测到 JSZip 模块名含本机构建路径并停止。固定打包工作目录、压缩模块名后复测。Chrome 159 直接加载解析模块，读取标题、备注、正文成功。Ubuntu 测试直接加载解析源文件，避免运行 Windows 版打包程序 | 038-build-b.log、038-path-red.log、038-path-green.log |
| 双端正文与权限 | 两端四次分页工具回执均有目标内容，未修改目标备注。Windows 核对三份合成原件字节。浏览器另测粘贴、拖放、去重、移除、错误格式、同名、清空和新建对话。未见原件进入上传请求。独立模式手改 zxSessions 不获启用 | 038-dual-final.log、038-web-c.log、038-standalone-final.log |
| 提示和主题 | 1366 宽浅色和 1024 宽深色均提示发送后可读取正文和备注。悬停使用文件名，未显示临时编号 | ppt-notice-light.png、ppt-notice-dark.png、ppt-materials.png |
| 开发验证 | Windows 398 项通过，2 项仅 Linux 运行。Ubuntu 42 项全过，含引擎退出和失败清理。迁移 4 项通过。PPT 读取与选择模块分别用 React 18、19 类型做严格检查 | 038-unit-final.log、038-linux-final.log、038-migration.log |
| 一次构建与对照 | 同一输入构建桌面、Web 和 Linux 归档。主面板除宿主标识外相同，内置技能 5 项及编辑器与预加载文件 303 份相同，双端技能目录及绑定一致，拒绝错包 | 038-build-c.log、038-dual-final.log |
| 文件与宿主 | 三编辑器手动与模拟工具写入、服务重启、冲突另存、原件保护通过。Microsoft Office 16.0 只读打开手动和工具成果，核对内容后文件未变。Word 材料试点回归通过 | 038-dual-final.log |
| 真实模型写入 | MiMo 固定合成输入。首轮桌面 Word 两次报告失败，未产生目标回执。最小请求后重跑全套，双端各三类文件均有回执，保存 XML 和 Office 16.0 打开复核通过。重跑时 Web Word 仍有一次失败后成功，原因未确定。未使用真实模型读取附件 | 038-live-final.log、038-live-retry.log |

第一次启动双端验收时最终报告尚未写完，输入不匹配，校验拒绝使用旧报告。等 pack:all 成功退出，使用同一批归档重新核对并通过，保留 038-dual.log。正式操作应等待打包完成再启动验收。

以下摘要标识本机构建，工作区包含另一项并行 Word 开发的改动。该改动未纳入本次备份。Windows 整机沿用 0.30.3，正式预装保持 0.21.8。

- zx-office-0.30.8.tgz SHA-256 71f75d102de2791b6ef7bbb6eaaf015154f99fc3ad722f2156b67d2d4eb97aa8
- zx-office-0.30.8-web.tgz SHA-256 b43dbb764135cf7ea6a239d059451d9e450bf168c9391130f2892a2f0bf87254
- zx-office-engine-0.30.8-linux-x64.tar.gz SHA-256 ee55459749d7b7f87be7af025068e776c28d1587797d563032c0dad25d49f001
- 插件构建输入 SHA-256 11643c5a02404168faa395815358c40faebfb9ad86e63a7d944771c4d3f1d8b4
- 双端面板 SHA-256 599e849f07aad879895676713383f9b77080adb5650cd550b2b7cccaca79f74e

桌面支持的全部附件类型、版式预览、Excel 多附件工具、正式主站历史和成果卡、企业 Linux、Chrome 86 实机仍待验收。PPTX 提取依赖浏览器支持压缩包解压流。

## 0.30.7 Word 材料写作与浏览器正文预览

2026-12-23，开发候选，未发布。[试点开关、权限与验收命令](../architecture/SHARED-PACKAGES.md#word-试点材料与附件正文预览)。本机 Windows、Node 24.22.2、DSH 桌面 0.2.2-rc.5。DSH Web 0.3.0-rc.2，主站 c9d271c，Chrome 159，WSL Ubuntu x64。证据在本地 .evidence/office-dual-runtime。

两端使用相同合成 TXT 第二行与 DOCX 第一段，目标文稿含独立标记。宿主模拟模型检查当轮输入包含两个获准片段、未含已移除内容和目标标记、没有写入工具。首次故意返回一条错误引用，Word 请求纠正，第二次仍返回错误引用，核对两条正确引文和省略提示。仅供开发验收，不向外部服务提交材料。

| 验收 | 观察到的结果 | 证据 |
| --- | --- | --- |
| 构建与测试 | 单次 pack:all 构建同版本双包及 Linux 引擎。Windows 389 项通过，另外两项在 Ubuntu 专项 52 项中通过。迁移检查 4 项通过。浏览器预览和试点校验模块分别用 React 18、19 类型做严格检查 | 037-build-final.log、037-unit-final.log、037-linux.log、037-migration.log、037-tsc.log、037-tsc18.log |
| Windows 原生选择 | 原生对话框依次添加 TXT、DOCX，侧栏测试接收器核对名称和 DOCX 原始字节摘要。只读问答后目标正文、两份原件不变。模拟转换服务不衡量 OfficeKit 实际排版 | 037-dual.log |
| Web 本机材料 | 选择、粘贴、拖放、重复文件和容量限制均通过。浅色 1366 宽核对 TXT 行号，深色 1024 宽核对 DOCX 段号。严格选区禁止预览。撤销后旧附件不可读 | 037-dual.log、material-txt.png、material-docx.png |
| 试点授权与重开 | 重开 Word 仅恢复已核验答复，旧卡不能读取本机文件。表格、演示和关闭试点后重启的 Word 均拒绝手改参数。独立服务拒绝试点，到期断开三种连接 | 037-dual.log、037-standalone.log |
| 文件与模型回归 | 三种文件外部改动后另存与原件保留通过。Microsoft Office 16.0 只读打开手动和工具写入结果。另用合成输入实测 MiMo，双端各三次工具写入均有回执且核对保存的 XML。真实模型未测试材料问答 | 037-dual.log、037-live-final.log |
| 同源核对 | 面板摘要相同，编辑器和预加载文件共 303 份相同，内置技能 5 项相同，双端宿主错包均被拒绝 | 037-dual.log、037-live-final.log |
| 附件权限边界 | 追加 3 个路由测试后 Windows 全量 392 项通过，2 项 Linux 专用跳过。在已连接模型的条件下模拟 15 个桌面附件和合并请求，三种编辑器均拒绝，正常主题查询放行。未修改运行代码 | 037-boundary-unit.log |

早期专项在断开连接后曾出现一次 /disk 返回 403，原因未确定。补充顺序记录后，三次专项和最终双端回归均在重新建立连接后查询成功。保留 037-materials-e.log 和后续重测记录，未放宽授权规则。

下列摘要标识本机候选包。构建工作区含并行开发的 Word 代码，未纳入本次提交。Windows 整机沿用 0.30.3，正式预装 0.21.8 未变。

- zx-office-0.30.7.tgz SHA-256 823ab7fab5691336160a3031e2845e651aabbe8282b04a9f726f7985bda984de
- zx-office-0.30.7-web.tgz SHA-256 8d90252cf25be8af42dcba82e72d25158b599d708b1df1404521a5b966eed94a
- zx-office-engine-0.30.7-linux-x64.tar.gz SHA-256 bf450e76e4030ad5e84595dcd6e86f85685efaac4aad49f7a6ad2e2fd81f2489
- 插件构建输入 SHA-256 0b840061d0c297d73ae196c63f55236b5f367a74954ec55263725f9ac1226003
- 双端面板 SHA-256 599e849f07aad879895676713383f9b77080adb5650cd550b2b7cccaca79f74e

范围限制包括浏览器无法持久取得用户电脑上的文件权限。重开后按需重新选择。这里只验收 Word 简单 DOCX 和 UTF-8 TXT 可提取的正文。桌面版侧栏的版式预览、Excel 和 PPT 的材料能力、正式宿主历史和成果卡、Chrome 86 实机及企业 Linux 部署尚未证明一致。

## 0.30.6 断开后的只读预览与重连

2026-12-23，开发候选，未发布。[用户入口与限制](../architecture/SHARED-PACKAGES.md#编辑器异常时只读核对)。采用 Windows 桌面 DSH 0.2.2-rc.5、DSH Web 0.3.0-rc.2、Chrome 159 连接 WSL Ubuntu x64。所有文件均为验收样本，日志与截图在本机 .evidence/office-dual-runtime。

首次 Windows 全量测试读到了尚在构建中的运行时，6 项缺少产物。待编译完成后再验收。首次 Web 测试中，Excel 预览后从首页进入断开的旧窗口，模型请求收到 403。无模型服务同一路径出现磁盘查询 403。用旧包重现，观察到 /disk 和 /assistant 各一次。修正断开状态和迟到状态消息，继续拒绝无连接请求。复现见 036-unit.log、036-dual.log、036-standalone.log 和 036-disconnected-red.log。

### 修复后复验

| 范围 | 观察结果 | 证据 |
| --- | --- | --- |
| 单次构建 | Windows 本机 Node 24.22.2 启动 pack:all。两包共享面板及 303 个渲染和预加载文件、5 项技能，核对输入摘要。Web 主站 release-0.0.1 对应 c9d271c | 036-build-fixed.log、release/zx-office-0.30.6-comparison.json |
| 基础回归 | Windows 387 项通过，Linux 两个条件用例在 Ubuntu 专项 50 项中通过。迁移检查 4 项通过。只读提取与工作副本模块通过 TypeScript 严格检查 | 036-fixed-unit-final.log、036-fixed-linux.log、036-fixed-migration.log、036-tsc.log |
| 原生窗口 | Windows 桌面模拟首次启动失败，核对 Word 只读正文，无可编辑区。点击重开后可以编辑 | 036-fixed-native.log |
| 实际断开 | 浏览器连接 WSL 服务，重启 Linux 后关闭三类文件的真实 WebSocket。只读核对 Word 正文、Excel 数值、PPT 标题。点击重开后仍为原 ID，文件摘要相同，Excel 公式和 PPT 备注仍在。Word 未保存时断开不提供预览，取消重连后文字仍在。Excel 从首页返回时未出现磁盘或模型查询 | 036-fixed-dual.log、036-fixed-standalone.log |
| 权限与预览范围 | 无凭据 401，错误种类、路径式标识 403。未挂载模型服务同样可预览，主站授权到期关闭三条连接。1366 宽浅色和 1024 宽深色下检查只读栏、正文和操作按钮 | 036-fixed-standalone.log、read-only-docs-light.png、read-only-sheets-dark.png、read-only-slides-light.png |

双端离线回归和独立真实写入回归在同一批包上通过。离线验收包含三组一致的技能目录、文件冲突另存、重载、撤权。另在固定的合成任务中使用 MiMo，两个宿主均收到 Word、Excel、PPT 的工具回执并读回保存的 XML。Linux 重启后仍可读回。Microsoft Office 16.0 以只读方式打开 Web 的手动与工具写入文件共六份，摘要未变。见 036-fixed-dual.log、036-live-fixed.log。模型验收未挂载员工技能或企业材料，不外推为无延迟或没有失败。

下列摘要对应本机本次重打包，构建使用的并行 Word 编辑改动不在本次提交范围内。整机沿用 0.30.3，正式预装仍为 0.21.8。

- zx-office-0.30.6.tgz SHA-256 02feceeae23f8e7ca4b7c62b8f45adea38a9948a486f728140bcadbda4ac359c
- zx-office-0.30.6-web.tgz SHA-256 a51a0a8c3100c83ad7b4890b9d7e2a264f008b1ed30f30f652e1799f7c418e63
- zx-office-engine-0.30.6-linux-x64.tar.gz SHA-256 e7604f9b7c18f422efa7574af26ed0dba8da980d47ced92dac6348b6eaf69c9b
- 插件构建输入 SHA-256 90a291076b09c0b08c088d17c56954377b9f3ea8fac428463f9fa918cf6f18c0
- 双端面板 SHA-256 f68a2677349caac54b315ea3201b266fc553e6821179546ec0eadb5d1d5c58e5

已有桌面 Word 的附件写作试点由 ZX_WORD_EVIDENCE=1 控制，默认关闭。Web 的 BrowserFiles.url 只申请当前文件及会话，尚无对应试点入口，材料选择、来源授权恢复和侧栏附件预览仍需适配。这里验证的只读入口仅查看当前工作副本保存的文字。不能据此推定已支持完整附件预览、打印、未保存内容崩溃恢复、主站成果卡和全局历史。正式员工账号、Chrome 86 实机、企业 Linux 部署仍待验收。

## 0.30.5 宿主技能与文件回归

2026-12-23，未发布的开发候选。[需求和设计](../architecture/SHARED-PACKAGES.md#dsh-技能权限与共用实现)。Windows 桌面 DSH 0.2.2-rc.5 和 DSH Web 0.3.0-rc.2（c9d271c，Chrome 159.0.8154.108，React 18.3.1，WSL Ubuntu x64）各自使用本机宿主源码的 SkillRegistry 和五条合成注册项。Web 主站使用隔离身份。证据在本机 .evidence/office-dual-runtime。

| 验收 | 观察到的结果 | 证据 |
| --- | --- | --- |
| 实际面板 | 同轮两端 Word 各 5、Excel 各 5、PPT 各 7 条可见技能。按顺序核对名称、说明、模板绑定、停用与可用状态，三组摘要分别相同。手选、停用、恢复、自动发现及运行中撤销通过 | 035-guard-dual.log、skills-web-docs.png、skills-desktop-docs.json |
| 单人权限 | /skills 无凭据 401，错误文件或编辑器 403。主站撤权关闭三条连接。独立服务没有宿主技能，仅保留内置项，连续两轮到期后关闭三条连接并拒绝旧授权 | 035-guard-dual.log、035-expiry-b.log、035-expiry-c.log |
| 编辑与下载 | Linux 重启回访、三种格式外部改稿另存及重载通过。另用 MiMo 分别在两个宿主写入三种合成文件，核对回执和文件 XML。Microsoft Office 16.0 以只读方式核对 Web 下载的手动和工具写入文件共六份，摘要未变。模型测试未挂载个人或测试技能库 | 035-live-dual.log、035-guard-dual.log |
| 构建与回归 | npm.cmd run pack:all 一次生成双包及 Linux 引擎，共用 303 个编辑器和预加载文件、同一面板及五项内置技能。Windows 383 项通过，两个条件用例在 Ubuntu 专项 40 项中通过。迁移检查 4 项通过，另在 Ubuntu 验证 4 项输入检查 | 035-guard-build.log、035-guard-unit.log、035-linux.log、035-guard-test.log、035-guard-wsl.log |

独立服务首次到期检查时，Linux 已拒绝请求，Windows 签发端还返回成功。测试分开核对 Linux 拒绝和签发端自身截止时刻，主动撤销仍立即检查。未更改产品过期规则。

在同版重打前增加了[构建输入核对](../architecture/SHARED-PACKAGES.md)。测试修改服务端源码、改名、新增本机模板和修改构建脚本，均检测到变化。目录链接被拒绝，新增输出不影响摘要。模拟错误的输入摘要时，常规回归在解包前失败。原来的归档通过显式 --paired 检查。见 035-guard-test.log、035-guard-wsl.log 和 035-guard-archive.log。

重打后按包内路径和文件内容核对，Web 4 项全部相同。桌面 819 项只有重新编译的 xlsx-sidecar.exe 不同，可执行代码段 .text 相同，文件头与 .rdata 有变化。Linux 825 项中仅空白 Word、Excel、PPT 压缩文件不同，解开三份文件后仅 DOCX 创建和修改时间变化。见 035-guard-diff.log、035-guard-inner.log。此检查不保证原生工具或压缩包逐字节可复现。

真实写入的首次双端回归在增加构建检查前通过。重打后离线整轮通过。重打包第一次真实写入时，Windows Word 等待未保存状态 60 秒超时。保持相同提示与时限重试，桌面三种格式均收到回执、保存并读回预期 XML。该轮 Web Word 模型流报告失败且未返回写入工具，Excel 和 PPT 通过。上述两轮真实写入均按失败记录，未查明模型异常原因。见 035-live-guard-final.log 与 035-live-guard-retry.log。

保持新包不变，单独运行 npm.cmd run verify:web -- --compare-home --live-write --office。Word、Excel、PPT 均收到模型回执、保存并正确读回，Linux 重启后内容保留，Office 16.0 六份文件核对通过。见 035-live-guard-web.log。新包的真实模型路径分端复验通过，仍有间歇失败风险。

生产主站的 skill/available、skill/list 与 resource/list 还需要用真实员工权限验收。工作台只消费宿主提供的注册表。Web 尚未验证桌面全局历史和成果卡入口、系统打印和独占锁、未保存时崩溃恢复、Chrome 86 实机、企业网关及正式 Linux 部署。整机验收仍为 0.30.3，正式预装仍为 0.21.8。构建时工作区含并行的 Word 编辑改动，该部分不随本次提交备份。以下摘要只标识本机候选。

- zx-office-0.30.5.tgz SHA-256 f811bb46fa856615ccb55d1ea3e9eba97899a515c3e55bd8b324cf26453db74c
- zx-office-0.30.5-web.tgz SHA-256 edb587668b0729cfc817c2453f06956cd72ec00faae101f93687b8ffe3be9a64
- zx-office-engine-0.30.5-linux-x64.tar.gz SHA-256 d3ab24a0d04f66e67fa90a3bceae968e56a528e68e38754c9ada109cdf571bca
- 插件构建输入 SHA-256 62d4fb8267be852550b185093d3fc9af0b54328b256a022ee5d6dc2ed61d7788
- 双端面板 SHA-256 0482e298eec29289d8762a6ec137b72f6e8766d3270255e96ad6a9698f843912

## 0.30.4 外部改稿保护

2026-12-23，未发布的开发候选。[需求和设计](../architecture/SHARED-PACKAGES.md#linux-文件冲突保护)。本轮覆盖员工打开后另一进程修改 Linux 工作副本的情形。Chrome 159.0.8154.108、React 18.3.1、DSH Web c9d271c 连接 WSL Ubuntu x64。主站使用隔离身份，三个编辑器均打开合成文件。记录保存在本机 .evidence/office-dual-runtime。

| 验收 | 观察到的结果 | 证据 |
| --- | --- | --- |
| 桌面改稿检测 | Windows 原生编辑器分别打开三种格式，修改磁盘文件后保留当前编辑，再明确载入，外部文件摘要未变。Word 另测未保存文字先另存为独立 DOCX | 034-docs-disk-final.log、034-sheets-disk-final.log、034-slides-disk-final.log |
| Linux 文件实际替换 | 服务重启恢复工作副本后，继续编辑并由 WSL 文件操作把工作副本替换为起始版本。Word 直接保存、Excel 从冲突提示另存副本、PPT 另存后载入。三种格式均生成新的最近文件，读取其中的正文、D4 数值或备注，原件和外部版本保持不变。载入后不再显示刚才的编辑 | 034-dual-final.log、034-release.log |
| 状态与权限 | 1366 宽浅色和 1024 宽深色下核对冲突提示与操作按钮，未溢出。无凭据访问 /disk、/editing 得到 401，错误文件 ID 得到 403。主站撤权和无模型独立服务到期各关闭三条连接 | conflict-docs-light.png、conflict-sheets-dark.png、conflict-slides-light.png、034-expiry.log |
| 模型和下载 | 双端 MiMo 固定合成任务各三项，工具、回执、文件内容及 Web 重启回访通过。Office 16.0 只读核对 Web 的手动及工具写入文件共六份。真实模型验收与离线冲突验收分开执行 | 034-live-dual.log、034-dual-final.log |
| 自动检查 | Windows 374 项通过，两个条件测试另在 Linux 执行。Ubuntu 专项 28 项、迁移检查 4 项通过。独立文件操作与保存确认模块通过 TypeScript 严格检查 | 034-unit-final.log、034-linux.log、034-migration.log、034-tsc.log |

初验发现 PPT 保存成功回执可能先于编辑器清除未保存标记。已改为等待同一文件的状态确认，新增修改、连接改变或超时均阻止载入。三种格式重新验证通过。移走文件、硬链接、另存失败、发布中断后的两种恢复分支由文件测试验证。未模拟断电、磁盘损坏、独占锁或持续并发写入。

运行 pack:all 构建三个制品。调整共享文件栏后复用同一批引擎重打双包。真实模型验收使用的桌面包摘要为 f8d60f5164f30cd163d7da3955b28196872b7baed7be3f407f77a4cf61d09ca9。更新包内 README 后再次封装桌面包。排除 README 后，818 项的路径、模式及字节摘要清单完全一致。见 034-before-readme.log、034-after-readme.log。最终归档与同一份 comparison.json 核对。

- Windows 插件 SHA-256 为 006dc73a6e037218a62d939a1d7a1a3260caeba505a28f98ec4ed4564c2c1910
- Web 插件 SHA-256 为 59b73fe973de38134c7eb9042abaa2e835210f3715c541d5465afe12a360d054
- Linux 引擎 SHA-256 为 b406204fa5a95e033f839f1dc26dce5416d3d0a41a19eb3c12671cfad6a8771f

本次未打 Windows 整机，最近整机证据为 0.30.3。沿用正式预装 0.21.8。并行 Word 工作区变更仍在，开发包来自构建时工作树，迁移提交不包含该任务。浏览器无法自动监视上传源在用户电脑上的后续变化。Web 与桌面系统文件对话框、打印、未保存内容崩溃恢复、个人技能、成果卡与全局历史、企业账号、正式 Java 主站及 Chrome 86 实机的差异或待验状态仍保留。

## 0.30.3 双端真实工具写入补验

2026-12-23，开发候选。复用下节列出的两包及 Linux 引擎。使用 Node 24.22.2、Windows 原生 Electron、DSH Web c9d271c、Chrome 159.0.8154.108、React 18.3.1 和 WSL Ubuntu x64。两套环境的工作区与会话服务均为测试实现。使用 MiMo-V2.6-Flash 的真实返回，输入为固定合成指令、单一工具定义和新建表标识。未将原始上下文或企业资料交给模型。

| 同一项验收 | Windows 桌面 | Web 连接 Linux |
| --- | --- | --- |
| Word 手写 KeepAllThree，在第一段之后插入周三通知 | insert_content、回执、保存后 DOCX 原文在前，新增段有编号和周三 | 相同，服务重启后回访通过 |
| Excel 手填 A1 为 123，请求将 C3 改为 42 与 37 的合计 | propose_operations、回执、保存后 XLSX 中 C3 为数值 79，A1 仍为 123 | 相同，服务重启后两格数值均保留 |
| PPT 手填第一页备注，再要求改写为周四提示 | apply_ops、回执、保存后 PPTX 的第一页备注含编号和周四 | 相同，服务重启后回访通过 |

- npm.cmd run verify:dual -- --live-write --office 通过。先后校验同一批归档。Windows 走原生另存和保存，用已构建桌面入口及隔离主机。Web 下载的手动与工具写入件各三份，Microsoft Office 16.0 只读复核后摘要未变。随后撤权关闭 3 条连接。首页两种主题各比对 14 个元素，位置尺寸最大差为 0 CSS 像素。比较结构和任务结果，不要求两次独立生成的文字逐字相同。见 033-write-paired.log、033-live-native-c.log、033-live-write-c.log。
- Excel 初始指令“写为”被解析为只读。改用“将 C3 改为”，单测锁定仅 C3 写权限，产品权限未调整。合并流程中 Web Word 首次返回错误，编辑器自动重试后写入成功。该次具体错误原因未确认。随后补测回执阶段失败也不得放开第二次写入，修改仅限验收程序。Windows 365 项通过，2 项条件跳过在 Ubuntu 另验，Ubuntu 专项 11 项通过，迁移检查 4 项通过。见 033-live-test.log、033-live-linux-enabled.log、033-live-migration.log。
- 清除本次子进程的开发模型凭据后，npm.cmd run verify:dual -- --office 和 node scripts/native-test.mjs --single 均通过。见 033-write-offline-final.log 和 033-write-native-default.log。

### 0.30.3 Windows 整机补验

基于已验收的同一份桌面插件，node scripts/candidate.mjs 生成独立清单。scripts/package.ps1 调用离线 pilot 流程，10 项构建检查通过，装配目录中的 zx-office 归档摘要与下节桌面归档一致。宿主离线包检查、技能加载、DOCX、XLSX、PPTX 转 PDF、渲染和重算通过。Windows x64 未签名测试安装包的 SHA-256 为 81851e12117b32243b6a1019837b792c18ccc288b7f7af786820c611a44aa889，启动前后摘要一致。

用 node scripts/desktop-test.mjs --skip-key --single 从该包隔离启动，核对欢迎页、无凭据跳过、抽屉、首页、合成 Word、未保存保护、正文落盘和重开。受测编辑器未请求外部 HTTP 或 HTTPS。Excel 与 PPT 实际编辑证据来自原生专项，整机未执行真实模型验收。整机包含本机候选清单的其他工作台，未修改正式预装清单。安装包保留在 zhixun-desktop/apps/desktop/.desktop-build/zx-office-0.30.3/unsigned-artifacts。见 033-pilot.log、033-pilot-archive.log、033-desktop.log 和 033-pilot-hash.log。

## 0.30.3 工作台访问授权和真实模型短句

2026-12-23，开发候选，未发布。本文的授权、模型和桌面结果更新 0.30.2 对应项。旧版整机记录只属于旧版。部署条件及失败处理见[共用工程与单用户验收](../architecture/SHARED-PACKAGES.md)。

| 场景 | 结果 | 本地记录 |
| --- | --- | --- |
| 双端构建 | 执行 pack:all。实测发现静态工作台拒绝 POST 和自定义请求头，修复后用已构建的引擎重打两端，调整签发端时钟误差后重新构建 Linux 服务及 Web 包并完成前后两次归档核对。公共面板去掉平台常量后的摘要、303 个渲染器及预加载文件和 5 个技能文件一致。桌面和 Web DSH 各自正确匹配并拒绝对方的包 | 033-build.log、033-pair-sw.log、033-pair-final.log、033-dual-final.log |
| 权限来源 | DSH Web release-0.0.1 c9d271c、Chrome 159、React 18.3.1、WSL Ubuntu x64。真实工作台页面和 Service Worker，主站插件清单、静态授权存储和登录为测试服务。Linux 归档中的 launch.mjs 由主站测试进程实际加载。浏览器获得的授权仅用于当前访问。错组织、错员工、错工作台、已禁用、已撤销、无 Cookie、重放和提前过期的凭据均被拒绝。350 毫秒时差回归通过 | 033-green-sw.log、033-green-clock.log、033-test-final.log |
| 主站撤权 | 浏览器保持打开，通过测试主站的 plugin/static/release 释放后向 Linux 发送签名撤权通知，三条连接全部关闭，旧会话读文件和新建返回 401，再次换取票据及使用撤销前未消耗票据返回 403。独立服务仅缩短服务端截止时间，未调用撤权接口，三条连接自然到期后同样失效 | 033-dual-final.log、033-expiry-final.log、033-live.log |
| 真实模型 | Windows 与 Ubuntu 上分别从 DSH 适配器取得 MiMo 回复。三类文件在 Web 各自的模型选择器显示 MiMo-V2.6-Flash。经实际编辑器预加载接口、WebSocket、Linux 服务、DSH 适配器收回本轮随机合成短句。使用开发凭据和隔离测试宿主，未发送业务材料。没有用此结果证明企业账号、真实写作或智能工具写入通过 | 033-mimo-probe.log、033-mimo-wsl.log、033-live.log |
| 文件回归 | 两次服务重启后分别确认手改和工具写入的内容可读，原件未变。工具指令由离线适配器产生。Microsoft Office 16.0 分别只读复核两组浏览器下载的 DOCX、XLSX、PPTX，检查正文、公式计算结果、数值和备注，六件打开前后摘要不变 | 033-dual-final.log |
| 首页与桌面 | 两种主题各 14 个可见元素的文字、状态、色值和字号一致，坐标宽高最大差为 0 CSS 像素。深色、浅色截图分别有 5532 和 11341 个不同像素。Electron 离线安装和 Windows 原生三编辑器通过，含 Word 未保存保护、Excel 插行和公式移位、PPT 可编辑结构及最近记录。本版后续整机补验见上节 | 033-dual-final.log、033-native-single.log、033-native-sheets.log、033-native-slides.log |
| 代码测试 | Windows 360 通过，2 个 Linux 条件项另验。Ubuntu 24 项通过，公共仓库迁移检查 4 项通过 | 033-test-final.log、033-wsl.log、033-migration.log |

本地证据存放于 .evidence/office-dual-runtime。归档在 release。并行 Word 段落及编辑可靠性任务有未提交变更，候选包包含构建时的工作树输入，当前提交不包含并行任务。按以下摘要辨识受测包。

- zx-office-0.30.3.tgz 的 SHA-256 为 8686f161480d827bcd4f294b6210ebb263b4febccfe7a42335aa9aa97c5a3e14
- zx-office-0.30.3-web.tgz 的 SHA-256 为 ee30986618ee57fcb61fc3aedb779105c9fffa0ac3da50ea93f84c56ccca7e4d
- zx-office-engine-0.30.3-linux-x64.tar.gz 的 SHA-256 为 86c68f6f4a0cd1e856a53f37e93a8214cb265848865b807025b92f9b03b3b23a
- 公共面板正文 SHA-256 为 b5354543d307aa36a348b54faf023ba1d798e199ae4960e8c01e336f7cb145bc

**仍有差异**　主站必须实现经服务端身份核实的授权解析和撤权通知。工作区无正式 Java 后端，未完成企业登录、主站正式授权及撤权交付、内网多机部署、Chrome 86 实机或多人隔离验收。真实模型已补验固定任务的实际写入，未验证企业模型、完整提示和任意业务请求。个人技能、聊天成果卡、全局历史、打印、占用、外部修改和异常恢复等延续下节限制。浏览器下载与桌面系统另存仍有行为差异。

## 0.30.2 单人托管助手、双包首页与文件互验

2026-12-22　已完成下表的开发回归，未正式发布。Windows 正式预装仍为 0.21.8。一个公共工程分别生成两种 DSH 安装包，Web 另配 Linux 服务。[部署与复验](../architecture/SHARED-PACKAGES.md)列出了前置条件和职责。0.30.1 的通用文件保护继续有效，Web 助手和 Word 文档会话按本节验收。

| 检查 | 实测结果 | 本地证据 |
| --- | --- | --- |
| 共用代码与包 | 已执行 pack:all。补齐宿主适配后重打两端并重新核对。双包移除平台布尔常量后的面板摘要一致，三类编辑器和预加载共 303 个文件与 5 个技能文件一致。桌面 0.2.2-rc.5、Web 0.3.0-rc.2 各自接收正确包并拒绝错包。核查归档贯穿双端回归 | 032-build.log、032-pair.log、032-final-dual.log |
| 代码回归 | Windows Node 24.22.2 通过 349 项，跳过 2 个 Linux 条件项。WSL Ubuntu x64 的运行时、授权、连接与助手专项 19 项全部通过。仓库迁移约束 4 项通过 | 032-test-final.log、032-wsl.log、032-migration.log |
| Windows 原生 | 真实 Electron 在离线安装环境加载三个编辑器，MCP 关闭。原生 DOCX 保存与重开，Excel 插行后公式移位、保存重开，PPT 备注和可编辑 XML、最近文件重开通过。原生测试宿主的工作台任务、交付副本、会话搜索及真实 AgentLoop 接离线模型测试通过。迁移导致的桌面测试依赖路径已修正 | 032-portable.log、032-native-single.log、032-native-sheets.log、032-native-slides.log、032-native-final.log、032-agent-final.log、032-tasks.log |
| Windows 整机 | 配套预装归档与本轮桌面包 SHA-256 一致。未签名候选启动、引导、五个办公场景、抽屉、合成 Word 手写、未保存保护、保存重开通过，受测编辑器未发生非回环 HTTP 请求。试点限制拒绝员工 CLI 安装。整机另测办公转换和重算通过 | 032-pilot-archive.log、032-pilot.log、032-desktop.log |
| 首页对照 | Web 在 Chrome 159 的 DSH Web 页面加载已安装客户端，Electron 从桌面包加载客户端和桌面宿主基础样式，测试插槽。对齐 1024 和 1366 窗口，面板分别为 744 和 1086 像素。深浅主题各 14 项的文案、状态、色值、字号相同，坐标和宽高最大偏差 0 CSS 像素。深色 632400 像素中 5532 不同，浅色 923100 中 11341 不同。未认定截图逐像素相同 | 032-final-dual.log、0.30.2-web-home 与 0.30.2-desktop-home 深浅截图 |
| 单用户手工 | 已装 Web 包，React 18.3.1 经 HTTPS 和 WSS 连接 Ubuntu 中的 Electron 44.7.0。三类文件上传、手改、取消替换、下载、原件不变、同时未保存及重启回访通过。三种空白新建、个人模板与技能目录通过。独立服务能编辑，拒绝助手请求。表格写入公式使用验收钩子 | 032-web-standalone.log、032-final-dual.log |
| 单用户托管 | 在 Linux 从安装包执行宿主入口。使用 Web 仓库的模型目录控制器、测试身份、模拟会话服务和离线模型响应。三端模型菜单、输入和流式结果，Word 会话回访与取消、表格流取消、助手缺会话和错文件拒绝通过。三个编辑器通过工具写入合成内容、保存、下载并解析 OOXML，再次重启 Linux 后均能重开看到写入。曾遇到 WSL 报就绪后 Windows 端口转发未建立，现主动校验 TLS 握手后申请授权，复测通过 | 032-home-c.log、032-final-dual.log |
| Microsoft Office 16.0 | Word、Excel、PowerPoint 分别只读打开两份浏览器下载件。手改正文与演讲备注为 WebAcceptance，B1 公式 =A1*3 计算得 15。工具写入的 DOCX 和 PPTX 含 OfficeToolWrite，XLSX 的 C3 为 79。六份文件均未保存，前后字节摘要一致 | 032-ms-a.log、032-final-dual.log |

**差异与未验项目**　上线主站尚须提供 /zx-office/launch 的已授权身份和插件权限。只能给一名员工使用独立进程与数据目录。Web 保存 Linux 工作副本、下载到本地，桌面有原生路径和系统另存。未验证或未提供正式账号撤权、真实模型、个人技能库、聊天成果卡和全局历史、完整文件占用与外部改稿处理、打印、崩溃恢复、全部格式命令、内网试点、Chrome 86 实机和多人隔离。PPT 工具事务只允许已列明的本地修改。不能由本表推断两端全部功能等价。

本地证据位于 .evidence/office-dual-runtime，归档在 release。开发包含构建时并行开发中的 Word 段落代码，不纳入本次迁移提交。请以摘要识别候选包，发布前用审批后的完整代码重新构建和验收。旧版 release/paired/0.30.1 保留对照。

- Windows 整机 DCE SUPER HARNESS.exe 的 SHA-256 为 05008235e49b629bffd7f8364c1070ff048764b9a59f0dd1ea3d8e7d36164b77
- zx-office-0.30.2.tgz 的 SHA-256 为 6ffce2c8b2488d2e9014f8c8a82028e0c36acb2e25dfd23077ae7a0b6bbf401d
- zx-office-0.30.2-web.tgz 的 SHA-256 为 bdffeece4fa49cec562ef8e73e04730a589d1626a994998b171001ba68e23462
- zx-office-engine-0.30.2-linux-x64.tar.gz 的 SHA-256 为 eef56fc0bce4120d57c609232a42c734af432ad34b582d1f8c149face4318109
- 公共面板正文 SHA-256 为 e9d5c5e85c75a965195ce3edd3ea36433dddc97d8e52b1d4379c4d0a18e7f5ba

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
