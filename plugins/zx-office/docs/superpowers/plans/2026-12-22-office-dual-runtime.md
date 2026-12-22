# 文档工作台双环境实施计划

> 2026-12-22 · R1 · 已获开发授权，实施中。进度与证据见[实施与验收索引](../../verification/OFFICE-DUAL-RUNTIME.md)。

**目标**　在 Windows 桌面现有功能不退化的前提下，让员工通过浏览器在 Linux 上独立完成 Word、Excel、PPT 的个人编辑和 AI 任务。

**架构**　单一 GenOffice-KW 基线，平台差异集中在启动、通信、文件和安全存储。生产候选按组织、工作区和员工隔离 DSH 与编辑器，复用智询身份与模型。KnowWork 仅供参考。

**技术基础**　Node.js ≥ 24.9、TypeScript、DSH 0.2.2-rc.5、现有 Electron 与 Rust 工程、Linux x86_64、Xvfb、Python 3 与 lxml。具体构建输入须由 T01 锁定。

**依据**　[产品需求 R01–R12](../../architecture/OFFICE-DUAL-RUNTIME-PRD.md) · [改造方案及接口](../../architecture/OFFICE-DUAL-RUNTIME.md) · [Windows 现行架构](../../architecture/OFFICE-ARCHITECTURE.md)

执行前先读[整体约束、开工检查与任务依赖](../../verification/LINUX-WEB-REVIEW-R1.md#code-agent-接手说明)、[源码切入点和协议](../../verification/LINUX-WEB-REVIEW-R1.md#按源码入口实施)、[四个异常场景的测试规格](../../verification/LINUX-WEB-REVIEW-R1.md#四个不能靠默认行为处理的场景)及[交接记录要求](../../verification/LINUX-WEB-REVIEW-R1.md#每次交接必须留下的结果)。本分册中的 T01–T11 与合并稿使用同一编号。

## 改造顺序

| 顺序 | 改动位置 | 具体做法 | 验证结果 |
| --- | --- | --- | --- |
| 1 · 保护桌面版 | 运行模式、构建脚本（T01–T02） | 先记录 Windows 现有行为，再把运行模式与构建目标分开。Linux 使用独立输出目录 | Windows 不配服务器也能工作，Linux 构建不改动桌面交付物 |
| 2 · 启动 Linux 引擎 | 镜像、启动器、Excel 原生程序（T03） | 构建 Linux 版 xlsx-sidecar，配置 Xvfb、字体和 Python。宿主与引擎在同一员工实例内启动 | 三端能打开，Excel 能实际读写，退出后资源释放 |
| 3 · 接通浏览器 | 网关、宿主接口、iframe 和三端消息处理（T04） | 代理 HTTPS 和 WSS，校验员工、标签和受信来源。只在实例内部使用回环地址 | 远程浏览器能打开编辑器，外部无法直连引擎 |
| 4 · 打通文件保存 | 文件选择、授权、版本与恢复（T05–T06） | 恢复受控上传下载。按文档 ID 绑定编辑器，保存后由服务端返回版本回执 | 用 Excel 验证修改重算、断线重试、重启取回和两人同名文件隔离 |
| 5 · 接入三端业务 | 企业身份、数据存储、Word、PPT 和模型（T07–T09） | 接入授权与密钥保护，复用编辑和模型逻辑，绑定任务与输入版本 | Word 修订、PPT 生成、成果卡回访和 AI 取消均不影响其他文档 |
| 6 · 验证交付 | 离线构建、运行管理与回退（T10–T11） | 验证断网安装、容量限制、异常恢复和版本回退 | Linux 可独立升级或停用，Windows 现有功能逐项通过回归 |

## 全局约束

- 下文 O 表示客户端 `plugin-project/zx-office/`，D 表示 `zhixun-desktop/`，S 表示 `zhixun-server/`。各路径相对所标目录。标为“新增”的文件、工具与命令是该任务的交付物，创建后才可运行。两仓按提交范围独立验收。
- Windows 默认模式、桌面包、原生程序、旧数据和离线工作流受保护。生产必须显式选择 Linux Web。Windows 本机 Web 仅作辅助测试。改动共享行为前先固定 Windows 对照。任务执行前核对工作树，保留当前未提交的办公改动和并行任务。
- 仅在已授权环境使用合成材料或明确获批的样本。先用现有依赖、缓存、离线输入。缺少镜像、浏览器或依赖时列出用途和预计大小，确认后再下载。模型联测仅用合成内容。不得上传真实办公资料、测试目录、凭据或外部参考仓。
- 每项先写能证明缺口的自动化测试，记录故障符合预期后再实现。基线采集本身以完整性校验为准。下列断言为验收规格，不是已存在的测试。每项完成后复测受影响桌面路径并审查差异。分别按范围提交、形成可独立撤回的变更，重大改动按授权备份。
- 在每个受影响仓库运行 `node scripts/check-design-sync.ts --staged`，交付前以本轮首个提交的父提交作为 `--base` 的实参再检查。同步需求、架构、测试记录、版本与影响范围。数据持久化改变时同步 S 的 `docs/production-storage.zh.md`。每阶段检查临时进程与构建目录，只清理可确认归属且无用的产物。

## 特别复核的五个场景

| 场景 | 期望 | 所属任务 |
|---|---|---|
| Windows 断网且没有 Linux 配置 | 旧档案和本机文件仍可编辑、保存和回访 | T01、T02 |
| 已在服务器保存，响应返回前断网 | 重新查询原操作只得一个已提交版本 | T05 |
| A 标签选文件，B 标签随后选择另一份 | 选择凭据彼此独立，错误标签、重放和退出后被拒。同类编辑器只有一个可写，另一标签先预览 | T04、T06 |
| 旧租约的 AI 结果在另存或换稿后到达 | 不写入新目标，人工内容保留 | T09 |
| 回收恰逢导出、模型调用或磁盘写满 | 暂缓回收或进入可恢复状态，不显示虚假成功 | T07、T10 |

## A　保护 Windows 基线

### T01　建立可重跑的桌面与来源对照　R01、R12

**文件**　O 新增 `docs/verification/OFFICE-DUAL-RUNTIME.md`、`scripts/check-office-inputs.mjs`、`tests/office-inputs.test.mjs`。核对 `scripts/dev-paths.mjs`、`scripts/upstream.mjs`、`scripts/engine.mjs`、`scripts/candidate.mjs`、`scripts/package.ps1`、`scripts/desktop-test.mjs` 和现有预装清单。测试结果与制品留在本机验收目录。

- [ ] 建立 `rejectsWrongEngineInput`，将合成清单中的引擎提交、转换输入或制品摘要改一项，要求拒绝并点名该项。先记录缺检查器，再以错误输入拒绝、正确输入通过核实断言。
- [ ] 创建只读输入检查器，输出桌面包与插件版本、Git 基线和当前差异标识、五份补丁、摘取模块、原生架构、工具版本、许可证和摘要。用本机可信清单作对照，不把敏感路径写进仓库。
- [ ] 在 O 运行 `node --test tests/office-inputs.test.mjs`、`node scripts/check-office-inputs.mjs`、`npm.cmd test`。按合并稿“Windows 候选核验与补齐”核对改前配套记录，再运行相应的 `node scripts/desktop-test.mjs`。缺包或不匹配时不得以发布版冒充对照。
- [ ] 用合成样本记录桌面打开、另存取消、只读、占用、第三方改稿、退出恢复、原件摘要、成果卡、回访、AI 中断与 Windows 原生 Office 打开结果。留存实际使用中的已验收包与可回退清单。现状异常单列并判断是否影响后续对照。
- [ ] 只提交检查器、测试和无敏感信息的验收索引。缺少可信 Windows 对照时不得开始共享实现改动。

### T02　显式运行模式与独立构建　R01、R02

**文件**　O 新增 `src/runtime-mode.ts`、`scripts/build-target.mjs`、`tests/runtime-mode.test.mjs`。修改 `scripts/dev-paths.mjs`、`scripts/engine.mjs`、`scripts/build.mjs`、`scripts/local-only.mjs` 和 `src/index.ts`，保持 `scripts/pack.mjs` 的桌面校验。

- [ ] 新建 `desktopDefaultUnchanged`、`linuxRequiresExplicitConfig`、`linuxCannotOverwriteDesktop`。断网 Windows 无配置仍走桌面，已有本机 Web 预览可用。合成恶意 query、非法目标目录和不匹配平台必须拒绝。用隔离目录断言构建输出互不覆盖。T02 先验证模拟写入和目录保护，T03 再验真实 Linux 产物。
- [ ] 定义宿主配置选择器 `resolveOfficeMode(config, platform)`，结果限定为 `windows-desktop`、`local-web-preview`、`linux-web`。不得从请求体和页面推断。仅 Linux 运行入口要求可信域、用户目录和内部连接配置。
- [ ] 构建目标区分 `windows-x64` 与 `linux-x64`，共享变换只登记一次。Windows 保留当前命令，Linux 输出至受控独立暂存目录。写文件前检查绝对路径、目录联接和重叠。生成包含插件、引擎、协议与平台的候选清单。
- [ ] 在 O 运行 `node --test tests/runtime-mode.test.mjs tests/local-only.test.mjs` 与 `npm.cmd test`。使用隔离候选目录按[现有构建验收](../../verification/OFFICE-VERIFICATION.md#复验入口)核对文件集和桌面启动。记录 Windows 交付物摘要供 T03 复核。
- [ ] 提交平台选择与构建防护。先核对默认路径不变，再放行 B。

## B　用合成 Excel 验证 Linux 远程编辑

### T03　可复现的 Linux 引擎和私有运行实例　R01、R02、R07、R12

**文件**　O 新增 `deploy/linux/Office.Dockerfile`、`deploy/linux/entrypoint.sh`、`scripts/build-linux.mjs`、`src/linux-runtime.ts`、`src/linux-entry.cjs`、`tests/linux-runtime.test.mjs`。调整 `scripts/build-target.mjs`、`scripts/dev-paths.mjs`、`scripts/engine.mjs`、`scripts/build.mjs`、`scripts/local-only.mjs`、`src/index.ts`。保持 Windows 的 `scripts/sheets-engine.ps1` 独立。

- [ ] 写 `rejectsWrongSidecar`、`inheritsDisplayOnlyOnLinux`、`engineExitReleasesPort`。先证明当前 EXE、环境过滤和 Linux 目录缺口。
- [ ] 实现 `startLinuxOffice(profile, trustedOrigin, modelBridge, signal)`，只在实例内部返回引擎地址与关闭句柄。Linux 按 T01 清单构建 xlsx-sidecar、智询版引擎、插件及 DSH 运行环境。固定离线依赖和架构。编译器、原始参考工程和测试材料不进运行层。
- [ ] 用非特权账号、受控运行目录、虚拟显示和进程回收器启动。检查 Node SQLite、Rust ELF、字体、Python 隔离模式与 lxml，限制内部端口。保留本机模型桥和父子进程关系。启动超时、引擎崩溃或依赖缺失时清理本轮资源并报告明确故障。
- [ ] 在隔离 Linux 构建机先按合并稿“构建与配置合同”核对 `ZX_OFFICE_BUILD_INPUTS` 与独立可信摘要，再在 O 运行新增的 `node scripts/build-linux.mjs --target linux-x64 --offline`、`node --test tests/linux-runtime.test.mjs`。离线构建失败不得自动联网。用真实引擎打开合成空白三端，验证 XLSX 原生读写、退出重启和残留进程。记录镜像摘要和共享内存峰值。复核 T02 的 Windows 交付物摘要不变。
- [ ] 提交 Linux 专属入口与回归测试。只做到进程就绪不能申报远程编辑可用。

### T04　连接远程浏览器并隔离两名员工　R02、R05

**文件**　S 新增 `test/fixtures/office-auth.ts`、`src/office/access.ts`、`src/office/instances.ts`、`src/office/proxy.ts`、`src/office/gateway.ts`、`packages/protocol/src/office.ts`、`test/office-gateway.test.ts`、`test/office-contract.test.ts`。由 `src/main.ts` 显式启用独立办公监听器，保留 `src/server.ts` 的市场监听行为。O 新增 `src/office-instance.ts`、`src/office-contract.ts`、`tests/office-contract.test.mjs`、`src/office-origin.ts`、`src/web-session.ts`、`tests/office-origin.test.mjs`，调整 `src/index.ts`、`src/office-start.ts`、`src/preview.tsx`、`src/word-client.tsx`、`src/client.tsx`、`src/editor.ts`、`src/sheets-editor.ts`、`src/slides-editor.ts`、`scripts/engine.mjs`。

- [ ] 以两个合成主体验证 `firstLoginWithoutCookie`、`switchAccountClearsFrame`、`rejectUnknownBridgeFrame`、`ticketSingleUse`、`noCrossUserRoute`、`rejectUntrustedFrame`、`logoutClosesSocket`。加入 60 秒过期、请求转发头伪造、相同来源错误窗口、重启旧实例、WSS 断开及重连。记录现状 HTTPS 请求被插件拒绝。
- [ ] 从可信会话派生组织、工作区和员工，分配独立运行实例和 profile。B 阶段使用受控静态实例清单和仅测试身份提供方，禁用互联网访问，模拟登录代码不得进入正式镜像。主站与编辑器分别校验外部请求，内部受限转发统一处理资源和 WSS。主站登录 Cookie 只认主体，标签内存证明绑定文档会话及实例代次。验证只带域 Cookie 而缺少标签证明时，私有媒体、文件、WSS 均不能访问。
- [ ] 实现方案中的会话创建、票据兑换、标签绑定和撤销。为引擎和 DSH 分别保管内部令牌，禁止将进程 URL、内部 Cookie 或路径传给浏览器。三端共同核对可信窗口和来源。错误登录不得回退到桌面或匿名访问。
- [ ] S 运行 `node --test test/office-gateway.test.ts test/office-contract.test.ts`，O 运行 `node --test tests/office-origin.test.mjs tests/office-contract.test.mjs tests/local-only.test.mjs`。从另一台机器经 HTTPS 打开三端，核对字体、媒体、连接、断线重连、两个账号及无其他工作台的入口。保留脱敏网络结果。
- [ ] 分仓提交并记录兼容次序。若缺少可信主站会话，保持合成验证范围。

### T05　浏览器文件、工作副本和可重试保存　R03、R04、R05、R06

**文件**　S 新增 `src/office/leases.ts`、`src/office/operations.ts`、`src/office/documents.ts`、`src/office/versions.ts`、`test/office-versions.test.ts`。O 新增 `src/web-files.ts`、`src/office-grants.ts`、`tests/web-files.test.mjs`，扩充 T04 的协议样本和两仓合同测试，调整 `src/office-instance.ts`、`src/web-session.ts`、`src/word-client.tsx`、`scripts/engine.mjs`、`scripts/catalog.mjs`、`src/catalog.ts`、`src/disk.ts`、`src/home.tsx`、`src/sheets-main.ts`、`src/word-delivery.ts`、`src/conversation-history.ts`、`src/history-store.ts`。

- [ ] 写 `posixAndCaseDistinct`、`twoSelectionsIndependent`、`staleLeaseRejected`、`staleTabCopyOnly`、`recoverOperationAfterReload`、`commitReplyLost`、`previewCannotWrite`、`freezeRevisionChanged`、`oldSocketAfterSwitchDenied`、`replayAfterTakeover`、`takeoverRace`、`cannotLeaveWorkspace`。覆盖 0 字节、超限、类型不符、压缩展开、链接越界、中文空格、切换后旧通知。对照旧选择槽会覆盖首个授权，旧监听在 zxHost 下不绑定。
- [ ] 实现[文件和会话协议](../../architecture/OFFICE-DUAL-RUNTIME.md#文件和会话协议)。先用测试专用独立加密卷和事务元数据存放合成样本，重建引擎后保留。上传、打开、新建、另存、指定版本下载及删除均按主体和授权操作。先交付三端共用的文档 ID、受限路径解析和保存协议。T06 接 Excel 实际保存，T08 接 Word、PPT。禁止直接传路径。
- [ ] 在 Linux 恢复受控浏览器选择，统一预加载与主进程嵌入合同，不恢复任意目录选择及通用 Web API。切换时解除旧监听，再绑定新文件。接管先保护上一稿。单次选择授权按操作分开，写租约按员工和编辑器种类管理。
- [ ] 实现不可变快照、版本比较、操作回执、恢复点与待同步记录。用存储故障和断网注入验证同号重试只返回原版，冲突不覆盖。密钥或存储不可用时禁止明文落盘和虚假成功。
- [ ] S 运行 `node --test test/office-versions.test.ts test/office-contract.test.ts`，O 运行 `node --test tests/office-contract.test.mjs tests/web-files.test.mjs tests/catalog.test.mjs tests/conversation-history.test.mjs tests/word-delivery.test.mjs tests/history.test.mjs`。用合成快照和受控实例补查已确认版本在运行实例重建后仍能下载，回执和下载摘要一致。
- [ ] 分仓提交，记录对象、元数据、恢复点与失败重试边界。任何一条链路仍把任意宿主路径当作权限时，不进行下一阶段。

### T06　Excel 远程端到端及隔离决策　R01–R07

**文件**　O 新增 `scripts/linux-web-check.mjs`、`tests/linux-web-check.test.mjs`、`tests/web-sheets.test.mjs`。调整 `src/sheets-editor.ts`、`src/sheet-save.ts` 和 `scripts/sheets.mjs`，更新 T01 的验收记录。

- [ ] 建立 `crossSheetRoundTrip`。合成工作簿含“明细”和“汇总”，明细 A1、A2 为 10 和 20，汇总 B2 写入公式 `=SUM(明细!A1:A2)`，带筛选及引用该区间的图表。A2 改为 35 后结果 45，撤销后 30，重做后 45。另建仅大小写不同的文件和第二员工的同名文件。
- [ ] 按合并稿“验收工具的执行条件和结果”创建真实浏览器验收工具，使用现有本地浏览器及项目工具，分别记录合成账号、操作耗时、版本回执、文件摘要和异常场景。预检缺依赖就明确报告，禁止把自动化点击记为员工操作或直接改写下载文件。
- [ ] 运行 O 的 `node --test tests/linux-web-check.test.mjs tests/web-sheets.test.mjs tests/sheet-save.test.mjs tests/sheet-authority.test.mjs`，在隔离环境执行新增 `node scripts/linux-web-check.mjs --suite excel` 和 `node scripts/linux-web-check.mjs --suite isolation`。实际执行上传、复制粘贴、计算、下载、重新登录、重建后回访，再用 Microsoft Excel 核对公式和图表系列。
- [ ] 同一人 A、B 标签分别打开不同 XLSX，B 先只读。复验 `staleTabCopyOnly`。A 有未确认改动时拒绝自动接管，取消后 A 仍可写。分别测试拒绝、保存后同意、保留恢复点、失联过期、第三标签竞争和预留超时。接管后旧标签写入失败，刷新后查原回执、列恢复点、另存新稿可用。两人操作同名文件，互换请求、下载和历史入口均失败。Windows 使用同样本复测。
- [ ] 提交脱敏记录和工具。**Excel 验证**须覆盖真实打开和重算、重启取回、两人隔离、Windows 无新增回归、冷启动与峰值资源五项证据。未通过先修复根因，继续用合成样本验证。

## C　业务与数据完整性

### T07　企业身份、持久化和运行管理　R02、R04–R06、R12

**文件**　S 新增 `src/office/identity.ts`、`src/office/storage.ts`、`src/office/migrations.ts`、`src/office/lifecycle.ts`、`test/office-lifecycle.test.ts`，接入 T04、T05 模块，更新 `docs/production-storage.zh.md`。O 修改 `src/history-protection.ts`、`src/history-main.ts`，新增 `tests/web-recovery.test.mjs`。

- [ ] T07a 先用合成身份、卷和编辑记录写 `disabledEmployeeDenied`、`oldKeyStillReadable`、`noPlaintextFallback`、`busyInstanceNotReclaimed`、`recoverOperationAfterReload` 和 `deleteCopiesKeepOriginal`。未配置正式身份、密钥或保留策略时，生产入口必须关闭。
- [ ] T07b 从企业认可的 Web 身份取得员工和部门，服务端映射工作区权限并接入撤权。禁止把桌面员工 Key、启动令牌或管理凭据当浏览器身份。把静态实例清单替换为受控分配器，按身份加锁去重、配额拒绝、健康检查、闲置回收与异常恢复。
- [ ] T07a 用隔离存储验证合同，T07b 将同一合同接入获准的加密内容存储与事务数据库。建立主体、版本、回执、租约、恢复点、同步与删除队列，登记迁移版本及恢复步骤。验证密钥轮换、拒绝明文降级、过期清理、保留例外、断电恢复与同一卷单写者。
- [ ] S 执行 `node --test test/office-lifecycle.test.ts test/office-versions.test.ts` 和 `npm test`，O 执行 `node --test tests/web-recovery.test.mjs tests/history.test.mjs`。复跑 B 的工具，追加撤权后断开、过期清除、容器重建和备份还原。核对原聊天材料、桌面档案与服务端编辑副本边界。T07a 先用模拟的编辑专属 AI 消息、历史、同步副本与恢复点验证删除后均不可读。恢复旧备份后重放删除清单，原始聊天附件与独立另存件不受影响。
- [ ] 分仓提交并分别登记 T07a 与 T07b。T07a 通过且 T08 通过可进入 T09 合成验证。T07b 还须取得正式对接证据和 T09 复测记录。T07b 未验收前不能接收真实业务文件。

### T08　Word、PPT 与预览　R03、R04、R06、R08、R09、R11

**文件**　S 新增 `src/office/materials.ts`、`test/office-materials.test.ts`。O 调整 `src/preview.tsx`、`src/web-files.ts`、`src/attachment-preview.ts`、`src/editor.ts`、`src/slides-editor.ts`、`src/knowwork.ts`、`src/office-fonts.ts`、`src/attachment-render.ts`、`src/word-save.ts`、`src/slides-recovery.ts`、`scripts/linux-web-check.mjs`。新增 `tests/web-documents.test.mjs`。

- [ ] 加入 `materialCannotBecomeTarget`、`wordSelectionOnly`、`slideValidationFailureKeepsDraft`、`missingFontReported` 和 `previewFailureDoesNotBlockSave`。输入包含两页 Word、修订、只读材料、三页 PPT、文本 PDF、TXT、损坏文档及缺字体样本。
- [ ] 接入统一授权、保存、恢复和回访。PPT 手工保存与 AI 生成校验分开。字体、OfficeKit WASM 与打印分别验证。按现有界面系统保留正文、必要提示和取消路径。正式 AI 生成用例在 T09 验证。
- [ ] S 运行 `node --test test/office-materials.test.ts test/office-contract.test.ts`。O 运行 `node --test tests/web-documents.test.mjs tests/attachment-preview.test.mjs tests/office-fonts.test.mjs tests/word-review.test.mjs tests/slides-progress.test.mjs`。新增 `node scripts/linux-web-check.mjs --suite documents`。用实际 Word、PowerPoint 复核下载件，记录原件摘要、页序、分页、修订和可编辑性。记录宽窄窗口、深浅主题、侧栏切换和导出差异。
- [ ] Windows 运行 `node scripts/desktop-test.mjs`，按[现有运行验收](../../verification/OFFICE-VERIFICATION.md)补三端专项。提交测试与记录，缺少原生 Office 复核的用例标记待验收。

### T09　智询模型、会话与成果卡　R03、R05、R08–R10

**文件**　O 修改 `src/client.tsx`、`src/word-client.tsx`、`src/editor.ts`、`src/sheets-editor.ts`、`src/slides-editor.ts`、`src/model.ts`、`src/provider.ts`、`src/word-sessions.ts`、`src/word-delivery.ts`、`src/conversation-history.ts`、`scripts/linux-web-check.mjs`，新增 `tests/web-model-context.test.mjs`。S 新增 `src/office/assistant.ts`、`test/office-assistant.test.ts`，接入 T05 的同步队列与 T07 的清除清单和授权检查。

- [ ] 用内存模型流模拟暂停、迟到、取消、无权限和断线。验证 `rejectLateEditAtSamePosition`、`lateReplyCannotWriteNewDoc`、`otherUserNeverSeesSelection`、`staleAssistantCopyBlocked`。另一标签接管、切换目标或另存后原任务不能修改新稿。
- [ ] 先将历史、技能、模型与任务路由纳入两仓 v1 合同及允许列表。任务绑定主体、标签、文档、正式版本、编辑修订号、租约、选区及其摘要和模型。仅服务端使用模型凭据。保持 Word 会话选择、Excel/PPT 临时选择和默认值不变。成果卡区分原交付快照和工作副本，同步故障只重试未完成的动作。
- [ ] O 执行 `node --test tests/web-model-context.test.mjs tests/model.test.mjs tests/word-sessions.test.mjs tests/word-delivery.test.mjs` 和新增 `node scripts/linux-web-check.mjs --suite ai`。用获准的合成材料及真实模型分别做 Word 局部修订、Excel 选区改写、PPT 生成单页和手工继续。开发模型结果不计入企业内网验收。
- [ ] S 执行 `node --test test/office-assistant.test.ts test/office-lifecycle.test.ts`。用三端实际生成的合成业务记录复测停用、删除、队列重试和恢复旧备份，验证编辑专属内容不可读，原聊天附件和独立另存件不受影响。复检工作台搜索、切换账号、模型不可用与断网后手改，恢复网络并核对租约后保存。T07b 缺环境时记录待验收项。两仓按实际差异提交。

## D　生产准入与撤回

### T10　容量、离线与故障演练　R01、R05、R06、R12

**文件**　S 新增 `scripts/office-capacity.ts`、`test/office-capacity.test.ts`、`docs/office-linux-operations.md`。O 新增 `scripts/verify-linux-release.mjs`，补 `scripts/linux-web-check.mjs` 与 T01 验收记录。

- [ ] 建立 `releaseMismatchDenied`、`refuseAboveCapacity`、`restartDuringCommit`、`recoveryAfterDiskFull`。覆盖不匹配的镜像摘要、错误 CPU、磁盘写满、共享内存不足、强停、升级中断、旧协议重连及错误密钥。
- [ ] 检查制品、离线依赖、签名、许可和导入顺序。Linux 与 Windows 包不得混发。在禁止公网的目标网段验证冷启动和首次编辑。审查日志及浏览器请求，排除凭据、正文、服务器路径和真实文件名。
- [ ] 在隔离压测环境，O 执行新增 `node scripts/verify-linux-release.mjs --offline`、`node scripts/linux-web-check.mjs --suite recovery`，S 执行 `node --test test/office-capacity.test.ts`、新增 `node scripts/office-capacity.ts --profile pilot`。工具默认拒绝非获准隔离环境。按[容量与发布](../../architecture/OFFICE-DUAL-RUNTIME.md#容量与发布)的档位、时间、样本数和候选门槛测量，报告最先饱和的资源与最大合格并发。
- [ ] 演练撤回及回读。验证已保存数据、未同步记录和恢复点可按授权取回。旧版本不兼容时禁止回写。验证在途编辑期间回收会等待，故障后不会重复记账或创建版本。
- [ ] 提交运维手册及脱敏报告。容量不足则降低试点上限或另行评审资源，禁止取消隔离来凑并发。

### T11　双环境验收与发布决策　R01–R12

**文件**　O 更新 `docs/architecture/OFFICE-ARCHITECTURE.md`、`docs/architecture/CONVERSATIONS.md`、`docs/architecture/SHEETS-AND-SLIDES.md`、`docs/verification/OFFICE-DUAL-RUNTIME.md` 及文档目录。S 同步 `README.md`、`docs/production-storage.zh.md` 和 T10 运维手册。按实际版本更新本机总体设计总览。

- [ ] 按 T01 同一流程核实改后候选确实包含本轮改动。O 运行 `npm.cmd test` 和匹配的 `node scripts/desktop-test.mjs`，S 运行 `npm test`。分别记录桌面、远程 Web、真实办公软件和模型证据，另附仅办公工作台独立运行结果。
- [ ] 核对 T07b、T09 联合复测、T10 目标并发及回退记录，对照 PRD 逐行签收。每项写明样本、账号代号、硬件与浏览器、入口、期望、实际、摘要、证据位置、未覆盖范围及负责人。Windows 必经步骤不得新增。任一严重错误、必测项缺证或企业数据策略缺失，结论为不具备生产准入条件。
- [ ] 两仓分别执行全局约束中的设计同步检查、变更复核、按范围备份与临时资源清理。交付制品匹配清单、试点容量、操作指南和回退演练。将“具备试点条件”“试点通过”“正式发布”分别登记。
- [ ] 单独取得试点授权后，按企业服务端、运行管理、镜像、插件、Web 入口逐层开放给获准测试组。先核对合成任务，再按数据许可进入真实任务。审查窗口内发现越权或假成功立即停入并保全在途文件。正式发布须另有授权，不能由本计划自动触发。

## 回归与故障处理

| 检查范围 | 通过条件 | 不通过时 |
|---|---|---|
| 员工操作 | Windows 同样本未退化，Web 三端能完成并取回真实格式的成果，时间、操作和返工有对照 | 回到产生差异的任务，保持既有 Windows 发布 |
| 平台与安全 | 主体身份可信，授权、数据保留、删除、密钥、日志、出站和隔离有实测 | 关闭真实数据入口，保留隔离合成测试 |
| 运维与发布 | 容量、告警、启动、回收、离线安装、升级、回退和首版退出均有演练记录 | 限制试点或不开放入口，不用未验证版本覆盖旧版 |
