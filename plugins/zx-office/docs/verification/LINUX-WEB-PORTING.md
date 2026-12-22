# zx-office Linux DSH Web 适配检查

> 后续评审请读[双环境改造方案与实施计划（R1 合并稿）](LINUX-WEB-REVIEW-R1.md)。下文保留首次检查记录。剪贴板、文件回写和用户隔离的修订判断见合并稿。

- 检查日期：2026-12-22
- 检查对象：`plugin-project/zx-office` 源码 `0.29.53`，候选归档 `zx-office-0.29.53.tgz`
  （SHA-256 `ebc2d5a7b03c991645f383605f1af36b41f64ddd4fecc5f9d9aa043808381bd1`）
- 宿主基线：DSH `0.2.2-rc.5` Web profile
- 基线提交：`ef891f9be`（工作树含本轮尚未提交的 0.29.53 改动和其他工作线改动）
- 结论范围：Windows x64 本机 DSH Web 已验证；Linux 结论来自源码和运行链路静态检查，**本轮没有 Linux 实机执行结果**。

## 结论摘要

当前 `zx-office` 可以作为一个合法的 DSH bundle 在 Linux 的 `dsh plugin add` 流程中安装和启用，但**不能直接在 Linux DSH Web 后端完整运行文档编辑**。

- DSH 原生安装器不检查 `os` / `cpu`，`zx-office` 包也没有这两个字段和安装脚本；Linux 上的 DSH 会把它加入 profile 并启用。
- 进入编辑器后依赖 Electron 主进程、Windows x64 原生程序、本地回环 URL 和 Windows 路径身份，这些目前都不适用于 Linux 服务端。
- 如果生产环境是多名员工通过浏览器访问同一台或同一组服务器，还必须先决定 DSH Host 的多用户隔离模式。当前插件按“每名员工独立本机配置和进程”设计。

## 已在 Windows Web 环境验证的能力

这些是本轮已经修好、可以在 Linux 适配中复用的部分，不代表 Linux 已通过：

- `dsh-worktable@0.1.13` 的插件归档、加载、工作台抽屉和个人工作台入口正常；安装 `zx-office` 后出现「文档工作台」入口。
- `zx-office-0.29.53` 可通过 `dsh plugin add <tgz>` 安装，也可由 Web 插件页使用解压后的本地目录安装。
- 宿主设置 `DSH_OFFICE_ELECTRON` 指向 Electron 时，三端空白编辑器可打开；`ZX_OFFICE_PYTHON` 可覆盖 PPT 结构校验用的 Python。
- 办公首页 logo 已随客户端打包，不依赖宿主根路径 `/icon.png`。
- 模型选择读取宿主 `sessionController.modelCatalog()` 和默认模型；没有 `managedSelection` 的普通 DSH 宿主也能显示模型目录、默认模型和推理档位。
- 关闭启动的 cmd 窗口会停止 Node 服务和它启动的 Electron 子进程（Windows 启动器下已验证）。

## P0：Linux 服务端跑起来之前必须解决

### P0-1 远程浏览器来源与回环 URL

证据：[index.ts](../../src/index.ts) 的 `OfficeService.start()` 只接受 `dsh-app://app` 或 `http://127.0.0.1/localhost:<port>`；`/api/zx-office` 请求也只有在来源等于 `origin` 且属于这两类本机来源时放行。`OfficeService.launch()` 返回给 iframe 的是 `http://127.0.0.1:<随机端口>/docs/...`。

需要做的：

- 设计服务器公网 origin 的受控校验，不能放开为任意 Origin；保留宿主登录态、CSRF 防护、token 和一次性凭据边界。
- 为编辑器 engine 提供同源反向代理或独立可信子域名反向代理；不能把随机回环端口直接作为浏览器 `src`。
- 核对引擎页面、静态资源、预加载、`postMessage` 的 origin 校验在代理后仍然正确；核对 Cookie、CSP、HTTPS、路径前缀和缓存。
- 处理 DSH Web 自身的 `--host`、`--public-url`、`--trusted-host` 与反向代理配置；DSH 的 `--host` 不接受通配地址，需要绑定具体网卡地址或由前置代理终结 TLS。

### P0-2 Linux Electron 与无桌面运行

证据：[index.ts](../../src/index.ts) 在 Web 宿主中依赖 `DSH_OFFICE_ELECTRON` 外部路径；当前测试环境指向仓库 `apps/desktop/node_modules/electron/dist/electron.exe`。`dist/engine` 是 Windows 机器上由 GenOffice/KnowWork 固定源码构建的产物。

需要做的：

- 选定并验证 Linux Electron 版本（x64 先做，ARM64/LoongArch 另评估）；确认可执行文件、Chromium sandbox、共享库和无桌面运行方式（Xvfb 或 headless 参数）。
- 验证现有 engine 的 shell/docs/sheets/slides JS 资源在 Linux Electron 下能启动；不能沿用 Windows 的 `DSH_OFFICE_ENGINE=1` 嵌入分支。
- 设计每会话或每用户的进程数、内存、端口、临时目录、崩溃回收和优雅退出；避免每个用户残留 Electron 进程。
- 不能使用 `wine` 或容器内运行 Windows Electron 作为正式生产方案。

### P0-3 两个 Windows 原生程序必须移植

证据：[build.mjs](../../scripts/build.mjs) 只打包 `xlsx-sidecar.exe` 和 `win-clipboard-helper.exe`；[local-only.mjs](../../scripts/local-only.mjs) 在生成 engine 代码时硬编码这两个 `.exe` 路径和 `win-clipboard-helper.exe` 资源路径；[sheets-engine.ps1](../../scripts/sheets-engine.ps1) 用 PowerShell、MSVC Rust 工具链和 Windows 输出名构建。

需要做的：

- 为 Linux 编译 `xlsx-sidecar`（来自固定参考工程的 `apps/sheets/native/xlsx-engine`），修改插件构建 hook 和打包清单选择平台文件；在 Linux 上验收公式、筛选、图表缓存、另存重开以及大表测试。
- 替换 `win-clipboard-helper`：提供 Linux 剪贴板实现（Electron clipboard、xclip/wl-clipboard 或应用内复制）并验收复制、粘贴、选区与系统剪贴板互操作。
- 参考工程目前是固定外部开发输入；Linux 原生构建需要有可复现的构建机、源码版本、许可证和离线 Rust vendor。禁止修改参考工程，必要适配应留在插件构建脚本或另行锁定的产物中。

### P0-4 文件路径与文件身份目前是 Windows 专用

证据：

- [catalog.ts](../../src/catalog.ts) 使用 `win32.extname/basename/dirname/join/normalize`，并用 `/^[a-z]:[\\/]/i` 判断合法路径；Linux 的 `/home/.../a.docx` 会被忽略。
- [disk.ts](../../src/disk.ts) 用 `win32.normalize(path).toLowerCase()` 作为文件版本 key；[home.tsx](../../src/home.tsx) 的 `pathId` 把 `/` 换成 `\` 并转小写；[sheets-main.ts](../../src/sheets-main.ts) 也按小写路径去重。
- [history-store.ts](../../src/history-store.ts) 对文件路径做小写哈希；[history-main.ts](../../src/history-main.ts) 的后缀判断默认 Windows 路径格式。
- [history-protection.ts](../../src/history-protection.ts) 只在 Windows 使用 DPAPI，其他平台直接返回 `legacy` 密钥保护。

需要做的：

- 抽出跨平台路径规范化、显示名、摘要 key、路径相等和文件身份模块。Linux 区分大小写，不能简单保留 Windows 的小写折叠；需处理符号链接、`realpath`、同名文件、挂载点。
- 逐项验收 `chooseFile`、`previewPath`、`resolveFile`、最近文件顺序、外部修改检测、保存重开、恢复副本、另存为、服务端文件路径。
- 设计 Linux 下的 Word 版本/凭据保护：Electron `safeStorage` 依赖桌面密钥环，headless 服务端需要验证密钥环或采用宿主提供的加密服务，不能静默降级而不评估风险。
- 对中文路径、空格、大小写差异、长路径、只读目录、文件占用、磁盘移除分别做用例。

### P0-5 Python、lxml 和字体

证据：[index.ts](../../src/index.ts) 默认拼 `.../dependencies/python/python.exe`；[knowwork.ts](../../src/knowwork.ts) 用 `ZX_OFFICE_PYTHON` 执行随包的 `validate.py`，脚本依赖 `lxml`。额外办公字体通过 `DSH_OFFICE_FONT_DIR` 提供。

需要做的：

- Linux 上安装 Python 3 + lxml，或随离线包提供 Linux 版运行时；设置 `ZX_OFFICE_PYTHON=/usr/bin/python3` 并验证 `-I -B -X utf8` 参数可用。
- 验证 PPT 生成的 OOXML 结构校验；普通打开和手动保存是否不受影响也要分开记录。
- 字体文件本身为 TTF/OTF/WOFF，可跨平台复制；需要验证 Electron 页面里的 `@font-face`、Linux 本机字体枚举和回退。缺少办公字体不应阻塞基本编辑。

## P1：能够启动之后的完整性与生产化事项

### P1-1 服务端文件模型

当前插件围绕本机文件设计：系统文件选择器、本机最近文件、本地路径打开/另存、文件系统身份、剪贴板和恢复副本都在 DSH Host 所在的机器上。集中式 Web 部署前需要决定：

- 文件由员工从浏览器上传到服务端，编辑后下载；或
- 使用服务端文档库和用户目录，由服务端控制授权与保留期。

不能直接把浏览器上传的文件当作服务器本地路径传给 Electron 引擎，也不能让 iframe 任意访问服务器文件。需要补充上传大小限制、临时文件、权限、清理、并发保存和审计。

### P1-2 多用户与状态隔离

当前 `OfficeService` 是每个 DSH Host 一个实例，`word-preview` 的 SQLite、`draft`、最近文件授权、本机文件路径和引擎子进程都挂在同一个宿主 profile 下。多员工浏览器共用一台服务端时会共享这些状态，**不能直接当多租户服务使用**。

需要先确认生产拓扑：是每人独立 DSH 实例/容器，还是同一个 DSH Host 支持多员工。如果后者，需要 DSH 层和插件层共同的租户隔离设计（会话、文件、模型凭据、Electron 进程、端口、临时目录、日志、配额和清理）。

### P1-3 附件预览与 OfficeKit

附件预览调用宿主 `officeKit` 服务；工作区中该服务的可选原生包目前列出 win32、darwin 和 wasm，没有看到 Linux 原生 LibreOffice Kit 包。需要确认 Linux 上能否走 WASM 回退、字体和保真度是否满足文档侧栏预览要求；不可用时要有明确的降级提示，不能影响编辑主流程。

### P1-4 模型、凭据与内网访问

模型目录和默认模型已改为读宿主配置，普通 DSH 模型配置也可用；生产环境需要确认模型凭据只留在服务端、内网网关可访问且浏览器不接触密钥。需要验证 Word 会话级选择、Excel/PPT 临时选择、默认模型变更、模型不可用时的错误提示和回退，以及多用户之间不串模型上下文。

### P1-5 剪贴板、打印和系统集成

确认 Linux 下复制/粘贴、打印、PDF 导出、另存对话框、保存路径选择和外部打开链接的行为。当前本地文件选择器和剪贴板助手是 Windows/Electron 桌面路径，Linux 服务端需要浏览器上传或宿主文件服务适配，不能依赖服务器桌面的系统对话框。

### P1-6 安全边界

远程部署时至少需要重新审计：插件接口的 Origin/Referer 校验、token 与 Cookie、iframe 同源策略、反向代理信任头、文件路径穿越、用户上传内容、临时文件和日志中的敏感信息、Electron 进程参数注入，以及模型调用是否会通过工作台泄露凭据。现有 `DSH_OFFICE_ENGINE` 的打包桌面身份校验不能当作 Linux 服务端的鉴权方案。

### P1-7 安装器与离线依赖

此前讨论的“安装时检查，没有就安装”尚未实现。建议做成独立离线安装包/引导器：

- 检查目标 DSH 版本、Windows/Linux 平台和 CPU 架构；
- 缺 `dsh-worktable` 时从离线 tgz 安装；
- 安装 `zx-office-0.29.53`（或后续 Linux 版本）；
- 缺 Electron、Python/lxml、字体时从随附离线介质解压到服务端运行目录；
- 生成启动配置并验证路径与哈希；不联网下载；
- 模型凭据只检查并提示员工在宿主中配置，不能写进安装包。

当前 `D:\DSH_TEST` 的启动脚本仍直接引用开发机仓库和 `AI_Project_Dev` 字体路径，不是可交付的 Linux 离线包。

## 需要进一步检查的清单

- [ ] 在目标 Linux 发行版（先 x86_64）安装 DSH `0.2.2-rc.5`，用原生 `dsh plugin add` 安装 `dsh-worktable-0.1.13.tgz` 和 `zx-office-0.29.53.tgz`，确认 profile、bundles、客户端模块和插件页状态。
- [ ] 确认 Linux 上 DSH Host 的 Node 版本、`node:sqlite`、原生 addon 与当前 0.2.x 版本兼容。
- [ ] 用 Linux Electron 无桌面启动 engine，记录版本、参数、依赖库、sandbox、进程和内存；验证启动超时、崩溃清理和回环端口。
- [ ] 在远程浏览器经 HTTPS 反向代理打开办公首页，检查 office iframe URL、来源校验、Cookie、CSP、跨域和登录态。
- [ ] 编译 Linux `xlsx-sidecar`，验收 Excel 打开、输入、公式、跨表引用、图表、撤销、保存、重开、大表计算和剪贴板。
- [ ] 验证 Word 编辑、另存、重开、最近文件、外部修改检测、恢复、修订和审阅；覆盖中文路径、空格、大小写、符号链接和非 ASCII 用户名。
- [ ] 验证 PPT 打开、编辑、另存和 AI 生成页的 `validate.py` / lxml 校验。
- [ ] 验证 `DSH_OFFICE_FONT_DIR`、字体枚举和回退；确认字体许可文件随 Linux 离线包一起交付。
- [ ] 验证 Word 历史密钥保护在 Linux 的可选实现，不把 DPAPI 的 legacy 回退当作已验收。
- [ ] 验证附件预览的 OfficeKit / WASM 路径和字体保真度。
- [ ] 决定并验证多用户隔离：每用户独立 Host/容器，还是共享 Host 的租户化改造。
- [ ] 做并发、超时、异常退出、重启后的临时文件、Electron 子进程和端口清理测试。
- [ ] 做安全验收：远程来源、登录、CSRF、文件上传、路径权限、日志和密钥不泄露。
- [ ] 产出 Linux 插件归档与离线安装包（Electron、Python/lxml、字体、原生 helper），记录版本、SHA-256、平台和 CPU 架构。
- [ ] 若服务器是 ARM64 或 LoongArch，先验证 Electron 发行版以及 Rust/原生模块的可构建性，再排期；不要把 x86_64 方案视为已覆盖信创 CPU。
- [ ] 补充 Linux CI / 自动验收脚本；现有大量脚本依赖 PowerShell、Windows 路径和 Windows Electron，不能直接作为 Linux 回归。

## 建议的处理顺序

1. **先定部署拓扑和文件归属**：一名员工一个 DSH Host/容器，还是多人共享；文件留在浏览器终端还是集中存储。这个决定影响后续架构和工期。
2. **做 Linux x86_64 单用户最小可用 PoC**：DSH Web + Linux Electron + Linux `xlsx-sidecar` + 剪贴板替代 + 路径逻辑跨平台化 + Python/lxml 和字体。
3. **打通远程浏览器**：反向代理、公网 origin、宿主鉴权、iframe 和静态资源路径。
4. **再补多用户与文件服务**：租户隔离、上传下载/服务端文件库、配额和审计。
5. **最后做生产交付**：离线安装器、Linux 归档、自动化验收、ARM64/LoongArch 适配与安全评审。

## dsh-worktable 是否有同类问题

结论：`dsh-worktable@0.1.13` 没有 `zx-office` 那样的 Electron、Windows 原生程序和 Python 硬依赖，Linux 风险明显更小；但它同样**没有 Linux 实机验收**，需要在 Linux 上补验证和少量跨平台修正。

- 包本身是纯 JavaScript 的 DSH Host/Client bundle（`package.json` 没有原生二进制文件，也没有 `os` / `cpu` 限制）。工作台抽屉、项目/窗口布局、侧栏入口由浏览器和宿主 Web 服务提供。
- 平台分支已经存在：[01_content/src/index.ts](../../../dsh-worktable/01_content/src/index.ts) 的终端在 Windows 使用 `powershell.exe`，其他平台使用 `$SHELL || /bin/bash`；[pathutil.ts](../../../dsh-worktable/01_content/src/client/pathutil.ts) 能识别 `/` 开头的 POSIX 路径；服务端文件浏览用 Node `path`。
- 项目 README 的平台边界仍写明 Windows 是验证平台，macOS 为实验性支持，Linux 未列入已验证范围。见 [dsh-worktable README](../../../dsh-worktable/README.md) 的「平台」和兼容范围条目。

Linux 上需要额外检查和处理的点：

- [src/client/index.tsx](../../../dsh-worktable/01_content/src/client/index.tsx) 的 `samePath()` 会把路径统一转小写，Linux 区分大小写时可能把不同目录视为相同；需要改成按平台比较（路径也可以用宿主工作区 ID 比较），并在 Linux 回归同名不同大小写目录。
- 终端窗依赖运行环境里可加载的 `node-pty` 和 `ws`。找不到 `node-pty` 时终端升级路由不注册，终端窗会降级；这是可选能力，不阻断文档工作台入口。要交付终端功能，需要提供匹配目标 Linux/CPU 的 `node-pty` 原生构建。
- 文件浏览、Git 状态窗依赖宿主文件系统和 PATH 上的 `git`；Linux 部署环境要有 `git`。预览、上传/导出和 iframe 隔离依赖宿主 `webServer` 的路由鉴权，需要反向代理后重新核对来源校验和 Cookie。
- 浏览器端 localStorage/IndexedDB 与宿主 `webServer` 的 API 需要按 Linux Web 的 TLS/代理配置验收；Windows 上「已装并显示入口」不等于 Linux 验收通过。
- `engines.dsh` 只声明了少量 DSH 0.2.x 精确版本，未来 DSH 0.3+ 或新版本需要重新适配，不能依赖当前兼容声明通配。

对 `dsh-worktable` 的 Linux 验收至少包括：用官方 `dsh plugin add` 安装 tgz、健康路由、抽屉入口、个人工作台、窗口增删/拖拽/分栏、文件夹浏览、git 面板（若安装 git）、终端（若安装 node-pty）、预览沙箱、浏览器刷新和完整重启后布局/绑定保留。

## 覆盖“各种情况”还需要补充的维度

本文件是 Linux DSH Web 适配的起点，不是完整的全场景清单。只修完上面的 P0/P1 并不能自动覆盖以下情况：

- **目标矩阵**：Linux x86_64、ARM64、LoongArch 等 CPU 架构的 Electron 与 Rust/cargo 原生依赖可用性不同；`zx-office` 目前只对 Windows x64 做过验证，`engines.dsh` 只允许 0.2.x 的有限版本，DSH 0.3+ 和后续版本需要单独的兼容回归。信创终端浏览器可以是任意 Chromium/Firefox 类浏览器，而服务端 Linux 版本与桌面 Windows 版需要各自测试。
- **部署拓扑**：单用户单 DSH Host、每人独立容器、多个用户共享一个 Host、多副本负载均衡；反向代理、HTTPS终止、内部域名、会话粘性与跨节点共享存储都要提前定方案。
- **文件与数据生命周期**：文件留在终端上传/下载、服务端文档库、对象存储或挂载盘；配额、备份恢复、保留期、审计、删除与重试。
- **身份与权限**：公司 SSO/账号接入、模型凭据、工作区权限、多租户隔离、管理员策略和插件停用/回滚。模型凭据不得进入插件包。
- **模型与 AI 能力**：不同内网模型、上下文长度、推理档位、网络故障和重试；Word/Excel/PPT 内的 AI 工具、长文摘录和 token 预算要在 Linux 真实模型环境重新验收。
- **性能与容量**：每会话 Electron 内存/CPU、并发编辑人数、大 DOCX/XLSX/PPTX、冷启动和恢复用时、队列与进程上限；共享服务器上的 headless Electron 资源开销可能成为瓶颈。
- **可靠性与运维**：异常退出、OOM、主机重启、升级/升级回退、旧数据迁移、残留临时文件/端口/进程清理，以及健康检查和日志脱敏。
- **安全与合规**：远程浏览器来源、CSRF/XSS、文件上传扫描、路径穿越、iframe 沙箱、代理信任、插件权限、Electron sandbox、第三方代码/字体许可和离线交付审计。
- **发布与升级**：Linux 独立 tgz、配套原生依赖、离线安装器/版本检查、签名与哈希、DSH 版本矩阵、旧版本兼容回退；现有 Windows 预装清单、桌面安装包和 Windows 验收脚本不能替代 Linux 发布流程。
- **可选能力**：文档侧栏预览的 OfficeKit、技能库、记忆、自动授权、浏览器自动化等不是主编辑流程，但在生产验收前也要列出启用状态和 Linux 行为。

因此建议把本文件作为 **Linux DSH Web 的差距清单和 PoC 计划**，在确定生产拓扑、目标 CPU/发行版、文件归属和并发规模后，再形成正式的产品需求与验收矩阵；不能仅凭修复这些文件就宣布所有场景已适配。

## 关键代码索引

- [index.ts](../../src/index.ts)：`OfficeService` 启动 Electron、来源校验、各编辑器引擎入口、环境变量注入。
- [word-sessions.ts](../../src/word-sessions.ts)：Word 会话、模型目录选择、draft/session 绑定。
- [model.ts](../../src/model.ts)：模型桥接和 `agentDefaultModel`/`llm.stream` 调用。
- [catalog.ts](../../src/catalog.ts)、[disk.ts](../../src/disk.ts)、[history-protection.ts](../../src/history-protection.ts)：Windows 路径、文件身份和密钥保护。
- [build.mjs](../../scripts/build.mjs)、[local-only.mjs](../../scripts/local-only.mjs)、[sheets-engine.ps1](../../scripts/sheets-engine.ps1)：Windows 原生资源打包、路径替换和构建。
- [knowwork.ts](../../src/knowwork.ts)：Python/`lxml` PPT 结构校验。
- [office-fonts.ts](../../src/office-fonts.ts)：办公字体资源与回退。
- 当前 Windows Web 验证环境和启动脚本：`D:\DSH_TEST`（不是可交付生产安装包）。
