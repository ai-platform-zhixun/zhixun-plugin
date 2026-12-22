# 智询文档工作台双环境改造方案与实施计划

2026-12-22 · R1 · 已获开发授权，实施中。进度与证据见[实施与验收索引](OFFICE-DUAL-RUNTIME.md)。

**实施状态**　自 2026-12-22 起按本次用户授权开展开发、测试和验证；正式生产部署、真实企业数据接入和正式发布仍需单独授权。下文“尚未授权开发”“只评审”等表述属于评审稿编写时状态，以本说明、本轮用户授权和验收索引为准。

继续使用智询已锁定的 GenOffice-KW，共用 Word、Excel、PPT 的业务代码。保留 Windows 桌面入口和原生文件操作，增加 Linux 构建目标、浏览器文件通道和员工隔离实例。KnowWork 仅用于参考镜像构建、隔离和回收机制。

[接手与整体约束](#code-agent-接手说明) · [Windows 候选](#windows-候选核验与补齐) · [任务依赖](#执行顺序与每项交付) · [源码与配置](#按源码入口实施) · [协议与异常](#web-协议补充) · [实施步骤](#实施步骤) · [验收用例](#验收用例) · [交接要求](#每次交接必须留下的结果)

## Code Agent 接手说明

**交付目标**　员工在另一台电脑的浏览器里打开一份 XLSX，修改公式引用的数据，保存并关闭。销毁后重建该员工的运行实例，再登录取回同一版本，用 Excel 核对公式、结果和图表。另一员工看不到文件和对话。整个过程不得改变 Windows 桌面默认行为。Excel 是首条验证路径，完整范围还包括 Word、PPT、AI 和附件预览。

**当前状态**　评审稿，尚未开发或验收。只评审时按用户要求报告或修订文档。本文中的命令、复选框和任务说明不授予开发、部署、下载或发布权限。获开发授权后，按本次授权范围和已有证据选择任务。若仅授权 A、B，完成 T06 即报告结果。

### 可直接交给接手者的任务说明

> 请依据本文件和当前工作区 AGENTS.md，按用户在本次会话中明确授权的范围实施。先运行下方只读检查，核实两仓基线与未提交改动，再查 O 的 `docs/verification/OFFICE-DUAL-RUNTIME.md` 验收索引。此文件由 T01 新建，注意与 `docs/architecture/` 下的同名设计分册区分。首次实施从 T01 开始，接续实施从首个未通过且前置满足的任务开始。每项先写能复现缺口的测试，修复后同时验证 Windows 和受影响的 Web 路径。不要改上游检出，不要引入第二套平台，不要替换原安装包，不要自动迁移员工资料。交付时报告任务号、修改文件、两端测试结果、未验证项和下一步。若仅授权审查或改文档，不运行打包、故障演练或修改业务代码。

**接手顺序**　只拿到本文件时，先读本节和末尾 R01–R12，再按任务号查源码、协议和验收步骤。DSH 指智询宿主，O 是 D 内的办公插件，S 是独立企业服务端。下文“主站”指员工使用的 HTTPS 入口，“实例”指单个员工独占的 DSH、插件与编辑器运行环境。本文汇总实施约定，分册使用同一编号。发现实际代码或已批准需求有变时记录差异，先修订受影响的合同和测试，不凭较旧截图或计划覆盖现状。

**方案边界**　当前明确的是 Windows 桌面开发测试与 Linux 后端 Web 生产并存。以下采用单节点 Linux x86_64、企业内网、受管 Chromium 和本人短期加密工作副本作为评审建议。禁止把资料必须留在终端的业务纳入服务器编辑。企业尚未批准身份接入、保存期限、备份清除和密钥托管时只用合成样本。范围不含桌面资料上云、跨端同步、协作库、审批流、高可用集群或替换编辑内核。

### 整体约束

| 范围 | 必须遵守 | 发现偏差时 |
|---|---|---|
| 编辑器主线 | 只维护智询当前 GenOffice-KW 及已有构建变换。Word、Excel、PPT 的业务逻辑共用。KnowWork 只参考部署、隔离和回收。禁止改动参考检出、重复打五份补丁、并行维护第二套编辑器或引入 KnowWork 账号及聊天服务 | 变换锚点、版本或许可不匹配时停止该构建，报告具体差异。禁止模糊替换 |
| Windows 兼容 | 原始命令、插件 ID、本机地址校验、桌面对话框、原生程序、DPAPI、旧记录、离线手改均保持可用。无新配置时不得依赖 Linux。不得迁移或上传旧档案 | 新增回归即暂停相关共享改动的推广。用隔离副本复现，保留已有安装包与数据 |
| 四层职责 | 员工界面只显示操作和真实状态。办公业务只负责文档规则。DSH 负责会话、模型和执行。企业服务决定身份、授权、留存与审计。只安装办公插件也能完成本职任务 | 不新增插件登录、独立资料库或其他工作台硬依赖。不得用终端、文件浏览器或任意命令代替办公接口 |
| 信任边界 | 运行目标由受信启动配置决定。员工身份由服务端认证取得。所有私有请求复核组织、工作区、员工、文档和用途。不能以用户名、文件名、IP、Origin、浏览器传来的路径或标签号授权 | 身份、来源、租约、版本或密钥不满足时拒绝该操作。禁止跳过登录、放宽任意来源、开放引擎端口和通用 MCP |
| 数据保护 | 目标只有一个，添加材料只读。原件、交付快照、工作副本、恢复点分开。成功保存要有服务端正式版本回执。日志只留必要代号与结果 | 出现覆盖原件、串档、越权、假成功或已确认版本丢失，立即停入、保全待恢复数据并报告，禁止继续灰度 |
| 协作与资源 | 只改授权任务涉及的文件。保留并行任务、未提交改动、验收包和有效回滚点。先用现有离线输入。需要下载时先说明用途和预计大小，获得确认后再下载 | 禁止自行用 Git 恢复历史、全量暂存、重置工作树、替换正式预装清单或清理别人的构建目录。只清理本轮确认无用的临时资源 |
| 验证与发布 | 验证只用合成或明确获准材料。MiMo 开发联测仅用通用规则和合成数据。文档评审、开发、验收和正式发布分别记录 | Windows 本机 Web、模拟模型、HTTP 200、进程就绪和文件存在均不能单独作为 Linux 生产验收。缺证据标待验收 |

### 先核对真实工作区

- `D` 为 `D:\AI_Project\zhixun-desktop`，`O` 为 `D\plugin-project\zx-office`，`S` 为 `D:\AI_Project\zhixun-server`。D 和 S 是独立 Git 仓库，O 属于 D。不要在工作区根目录增加文件。先读根目录和各目标目录适用的 AGENTS.md。页面调整遵守现有设计及实机验收要求。
- 本稿参考 D 的 `ef891f9be` 加未提交的办公变更、S 的 `fff53c9`，候选插件 `0.29.53`。它们用于定位证据。当前工作树为准，提交号变化时按下方符号定位差异，禁止检出旧提交。特别核实 `src/index.ts`、`src/word-sessions.ts`、`scripts/build.mjs` 和测试是否有其他任务正在修改。
- 参考输入只读，位于 `D:\AI_Project_Dev\KnowWork-research` 下的 `GenOffice-KW`、`GenOffice`、`KnowWork`。以 O 的 `scripts/dev-paths.mjs` 和 `scripts/engine.mjs` 确认实际位置与提交。不要把外部源树、研究数据、单位模板或凭据提交进两仓。

以下 PowerShell 只读命令可在当前 Windows 工作区直接运行。先核实版本、候选包及文件归属，不会调用安装器或自动下载。

```powershell
$desktopRepo = 'D:\AI_Project\zhixun-desktop'
$serverRepo = 'D:\AI_Project\zhixun-server'
$officeRoot = Join-Path $desktopRepo 'plugin-project\zx-office'
$referenceRoot = 'D:\AI_Project_Dev\KnowWork-research'
node --version
foreach ($repo in @($desktopRepo, $serverRepo)) {
    git -C $repo rev-parse HEAD
    git -C $repo status --short
    git -C $repo diff --cached --name-only
}
foreach ($name in @('GenOffice-KW', 'GenOffice', 'KnowWork')) {
    $inputDir = Join-Path $referenceRoot $name
    if (Test-Path -LiteralPath $inputDir) {
        git -C $inputDir rev-parse HEAD
    } else {
        Write-Warning "缺少参考目录 $inputDir，请按构建清单判定受影响项目"
    }
}
$officeManifest = Get-Content -LiteralPath (Join-Path $officeRoot 'package.json') -Raw -Encoding utf8 | ConvertFrom-Json
$officeManifest | Select-Object name, version, engines | Format-List
$archive = Join-Path $officeRoot ('release\zx-office-' + $officeManifest.version + '.tgz')
if (Test-Path -LiteralPath $archive) {
    Get-FileHash -LiteralPath $archive -Algorithm SHA256 | Format-List
} else {
    Write-Warning "当前版本缺少候选包 $archive"
}
$buildRoot = Join-Path $desktopRepo ('apps\desktop\.desktop-build\zx-office-' + $officeManifest.version)
$preview = Join-Path $buildRoot 'preview-plugins.json'
$installer = Join-Path $buildRoot 'unsigned-artifacts\DCE SUPER HARNESS.exe'
$pilot = Join-Path $desktopRepo 'apps\desktop\config\windows-packaging\pilot-preinstalled-plugins.json'
foreach ($file in @($pilot, $preview, $installer)) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        Write-Warning "未找到 $file"
        continue
    }
    Get-FileHash -LiteralPath $file -Algorithm SHA256 | Format-List
    if ($file -eq $installer) { continue }
    $manifest = Get-Content -LiteralPath $file -Raw -Encoding utf8 | ConvertFrom-Json
    $entry = @($manifest.plugins | Where-Object { $_.name -eq 'zx-office' })
    $entry | Select-Object name, version, artifact | Format-List
    if ($entry.Count -ne 1 -or $entry[0].version -ne $officeManifest.version -or
        $entry[0].artifact -ne ('release/zx-office-' + $officeManifest.version + '.tgz')) {
        Write-Warning "此清单与当前办公版本不配套，禁止用作该版本验收 $file"
    }
}
```

**缺输入时的处理**　缺少可信 Windows 对照时，只能继续只读盘点、合成测试设计和获授权的独立工具工作。不得改共享实现或签收 T01。后续缺某项实机输入时，仅推进不依赖它的已授权部分，标记受影响用例待验收。并行改动按当前内容做最小差异，无法安全拆分时只暂停相关文件。

#### Windows 候选核验与补齐

1. 本次核对时 O 为 `0.29.53`，TGZ 与下方 Windows 对照摘要一致。正式 pilot 清单锁定 `0.21.8`，当前版本默认目录缺少候选清单和 EXE。以开工实查为准。先区分“上一已验收包（若有）”“改前对照”“本次改后候选”。每组记录 D 提交及工作树输入摘要、插件版本与 TGZ 摘要、实际预装清单摘要、安装包摘要及启动后加载的插件版本。只对上文件名或版本号不算配套。
2. 优先用有可信配套记录的独立安装包。默认候选在上方 `$installer`，从 O 执行 `node scripts/desktop-test.mjs`。已归档的集成候选用 `ZX_OFFICE_TEST_DIR` 指向 EXE 所在目录，`ZX_OFFICE_TEST_SHA256` 取自独立可信交付记录，再用 `node scripts/desktop-test.mjs --integrated`。不允许现场计算同一 EXE 的摘要作为信任依据。`--published` 仅验证发布包。真实模型用 `--live` 时不可带 `--skip-key`，密钥不写入命令、日志或索引。
3. 缺包时先核对目标真实路径、目录归属、并行进程、TGZ 来源及所有依赖制品。确认 `DSH_DESKTOP_PACKAGE_CACHE_DIR` 和 `DSH_DESKTOP_PILOT_PRIMARY_RUNTIME_DIR` 指向可用的离线输入，且目标未被占用、没有需保留的同名输出。已有匹配 TGZ 时在 O 依次执行 `node scripts/candidate.mjs`、核对生成的 `preview-plugins.json`、`pwsh -NoProfile -File scripts/package.ps1`。每步成功才继续。后者定向调用 D 的 `package:desktop:win:x64:pilot`，不能直接用默认 pilot 代替。缺 TGZ 或改后需重建时，先在隔离的完整构建副本核实版本和输入，核对两个原生 EXE 或用 `npm.cmd run native:sheets` 离线构建，依次执行 O 的 `npm.cmd run engine`、`npm.cmd run build`、`npm.cmd test`、`npm.cmd run pack:offline` 生成新候选。不得覆盖对照包或在工作区根目录新建副本。
4. `scripts/preview.mjs` 会先打包再检查版本，不能用 `npm.cmd run dev` 补救清单不符。现有 `scripts/candidate.mjs` 会加入代码与数图工作台。该包只作集成验证，须另在兼容宿主只安装办公工作台及必要宿主组件，验证入口、打开、保存、重开且无跨工作台调用。缺少独立证据时 R02 待验收。运行前先归档需保留的清单和对照，按仓库保留规则为长期复测包加 `.keep`。脚本成功退出可能回收构建目录并执行安装包保留策略。

### 执行顺序与每项交付

| 任务 | 前置条件 | 本项完成后下一项可依赖什么 |
|---|---|---|
| T01 | 已核实工作区 | 可复验的版本清单、Windows 对照样本和现有异常清单 |
| T02 | T01 | 明确的运行模式、隔离的构建目标、桌面默认路径回归 |
| T03 | T02 | 受限 Linux 实例、Linux 版表格引擎和可关闭的进程句柄 |
| T04 | T02，真实连接需 T03 | 测试身份、实例路由、HTTP 与 WSS 认证、三端空白编辑器。未接存储前只准打开测试空白页 |
| T05 | T03、T04 | 文档 ID、持久化版本、写租约、上传下载、保存回执及恢复 |
| T06 | T05 | 远程 Excel、双用户和重建回访的实测证据。A、B 的验收边界 |
| T07、T08 | T06 通过并获 C 阶段授权 | T07a 先用合成数据验证存储、撤权与回收合同。T08 可独立验证三端。T07b 另验企业真实接入 |
| T09 | T07a、T08 通过 | 接入模型和成果卡后，回跑真实生成记录的删除、撤权与备份恢复。T07b 缺证不得接入企业资料 |
| T10 → T11 | T09 后用获准隔离环境演练。生产准入另需 T07b、目标并发和企业策略 | T11 核对两端与全部必测项。缺项可出差异报告，不得判定可试点。试点和上线分别授权 |

每个任务遵循“先验证现状 → 写失败用例并确认原因 → 最小实现 → 新旧测试复验 → 审查差异与记录证据”。脚本或接口尚未创建时先记录缺口，补齐入口后必须让断言实际命中错误行为。缺包、命令拼写或目录错误不能作为行为测试证据。代码、配置、测试、设计差异与验收记录按任务归组并在获授权时提交。任何任务不得靠删除原断言、跳过 Windows 测试或放宽安全规则过关。

## 改造顺序

| 顺序 | 改动位置 | 具体做法 | 验证结果 |
| --- | --- | --- | --- |
| 1 · 保护桌面版 | 运行模式、构建脚本（T01–T02） | 先记录 Windows 现有行为，再把运行模式与构建目标分开。Linux 使用独立输出目录 | Windows 不配服务器也能工作，Linux 构建不改动桌面交付物 |
| 2 · 启动 Linux 引擎 | 镜像、启动器、Excel 原生程序（T03） | 构建 Linux 版 xlsx-sidecar，配置 Xvfb、字体和 Python。宿主与引擎在同一员工实例内启动 | 三端能打开，Excel 能实际读写，退出后资源释放 |
| 3 · 接通浏览器 | 网关、宿主接口、iframe 和三端消息处理（T04） | 代理 HTTPS 和 WSS，校验员工、标签和受信来源。只在实例内部使用回环地址 | 远程浏览器能打开编辑器，外部无法直连引擎 |
| 4 · 打通文件保存 | 文件选择、授权、版本与恢复（T05–T06） | 恢复受控上传下载。按文档 ID 绑定编辑器，保存后由服务端返回版本回执 | 用 Excel 验证修改重算、断线重试、重启取回和两人同名文件隔离 |
| 5 · 接入三端业务 | 企业身份、数据存储、Word、PPT 和模型（T07–T09） | 接入授权与密钥保护，复用编辑和模型逻辑，绑定任务与输入版本 | Word 修订、PPT 生成、成果卡回访和 AI 取消均不影响其他文档 |
| 6 · 验证交付 | 离线构建、运行管理与回退（T10–T11） | 验证断网安装、容量限制、异常恢复和版本回退 | Linux 可独立升级或停用，Windows 现有功能逐项通过回归 |

[逐项改造清单](#改造清单) · [Windows 回归保护](#windows-回归保护) · [网关和服务端边界](#网关和服务端边界) · [文件和会话协议](#文件和会话协议) · [实施步骤](#实施步骤) · [验收用例](#验收用例)

## 改造清单

| 改造点与证据 | 生产改造 | Windows 防回归 |
|---|---|---|
| [引擎转换](../../scripts/engine.mjs#L275)、[依赖路径](../../scripts/dev-paths.mjs#L6)、[资源清单](../../scripts/build.mjs#L27) | 同一源码执行共同插件转换，再选 Linux 入口、资源寻址和平台资产。独立构建上下文只接收已授权输入，构建前验证来源。镜像不能直接复制原版 KnowWork，也不能依赖开发机路径 | 默认命令仍生成当前桌面目录和文件集，Linux 任务不得清空 Windows dist |
| [原生程序替换](../../scripts/local-only.mjs#L76)、[原生构建](../../scripts/sheets-engine.ps1#L7) | 使用 Linux Rust xlsx-sidecar，核对架构、执行位、共享库和真实公式读写。剪贴板按浏览器权限支持，Windows EMF 增强不移植 | 保留两个 EXE、ASAR 解包规则和 MSVC 构建 |
| [启动器](../../src/index.ts#L79)、[进程入口](../../src/local-only.cjs#L8) | 受控启动器建立 HOME、LANG、DISPLAY、XAUTHORITY、XDG_RUNTIME_DIR、TMPDIR 和私有目录，校验 Xvfb、字体与资源后再起引擎。只传所需变量，禁用 MCP。跨 PID 空间不复用父 PID 监控 | 保留当前过滤规则、内置启动身份和退出行为 |
| [服务来源](../../src/index.ts#L145)、[iframe](../../src/client.tsx#L190)、[Word](../../src/editor.ts#L9)、[Excel](../../src/sheets-editor.ts#L77)、[PPT](../../src/slides-editor.ts#L59) | 统一受信来源和窗口校验，使用专用编辑器域名。代理静态资源、字体、媒体、WSS、上传与下载。同步调整 Cookie 和 [CSP](../../scripts/engine.mjs#L254) | 保留回环协议、桌面 Cookie 和错误来源拒绝用例 |
| [关闭 Web 文件能力](../../scripts/engine.mjs#L249)、[预加载参数](../../scripts/engine.mjs#L298) | 只启用经授权的浏览器上传下载。统一嵌入参数与会话，禁用服务器任意目录选择。恢复保存事件并在换稿时重绑。继续禁用通用 Web API | 原生选择、恢复询问、取消和另存不变 |
| [目录](../../src/catalog.ts#L21)、[磁盘保护](../../src/disk.ts#L7)、[历史](../../src/conversation-history.ts#L18)、[首页](../../src/home.tsx#L15)、[表格去重](../../src/sheets-main.ts#L12) | Web 以文档 ID 标识文件，路径只在受控目录内部解析。区分大小写，拒绝链接越界，不以容器 inode 作为跨重建身份。各标签授权独立 | 现有 Windows 路径、原件判断、最近文件及旧会话保持兼容 |
| [历史密钥](../../src/history-protection.ts#L9)、[版本键](../../src/history-store.ts#L20)、[模型状态](../../src/word-sessions.ts#L120) | 版本和草稿按主体、文档和会话隔离，临时选择按标签和任务隔离。服务端密钥封装取代无桌面密钥环依赖。密钥不可用时阻止不受保护的写入 | 现存 DPAPI 密文原机仍可读，不自动上传本机历史 |
| [PPT 校验](../../src/knowwork.ts#L10)、[字体](../../src/office-fonts.ts#L20)、[侧栏预览](../../src/attachment-render.ts#L11) | 镜像固定 Python 3 与 lxml、获准中文字体和预览依赖。验证 OfficeKit WASM 的转换及缺字表现。预览失败与编辑失败分开处理 | 保留现有 Python 路径和本机字体策略 |

## 推荐运行方式

```text
Windows 开发测试                              Linux Web 生产候选
智询桌面宿主                                  员工浏览器
    │ 本机原有接口                                │ HTTPS / WSS
    │                                      智询 Web 网关 ── 企业身份与权限
    │                                           │ 按组织、工作区、员工路由
    │                                      员工独立运行实例
    │                                           ├─ DSH Web 宿主及办公插件
    │                                           ├─ 本机模型桥与受限转发
    │                                           └─ Xvfb + 智询版 Electron
    │                                                   │
本机智询版 Electron                               Linux 原生表格引擎
    │                                                   │
Windows 原文件、DPAPI 及会话                    隔离工作目录 ⇄ 本人版本存储
```

**先按人隔离整个宿主与编辑器。** 组织和工作区相同且员工相同才可复用实例。不同标签仍须独立授权。现有 [模型服务](../../src/model.ts#L207)绑定回环，[调用端](../../src/provider.ts#L8)只访问本机。[历史](../../src/conversation-history.ts#L20)和[成果卡](../../src/word-delivery.ts#L39)直接读取宿主文件。将 Office 单独移到另一网络空间，会同时改变模型通信、文件可见范围和父进程退出判断。共享单一 DSH 也会共享草稿和模型状态。

首轮建议每个隔离单元内由同一 DSH 父进程按需拉起一个编辑器进程树，保留本机私有回环和最小办公目录。员工不再需要编辑时先回收编辑器，DSH 是否可回收还要检查其他对话和任务。桌面原有进程管理保持不变。按实测资源上限控制同时运行的实例数。资源不足时排队，禁止不同员工共用同一 profile。

| 智询四层 | 本次职责 | 边界 |
|---|---|---|
| 员工使用 | 工作台入口、成果卡、侧栏、保存与下载状态、错误恢复 | 页面只收展示名、授权标识、版本与状态，不收原始服务路径或引擎令牌 |
| 专业业务 | 编辑、校对、审阅、选区、模板与文件保真 | 工具仍限当前文档和获准只读材料，保留人工确认 |
| 智能执行 | DSH 会话、模型代理、文档操作、进程和版本回写 | 每次执行复核身份、授权、编辑租约与输入版本。实例内仅允许需要的能力 |
| 企业治理 | 企业身份、工作区授权、实例配额、加密策略、发布与审计 | 治理后台不保存文档正文。受控文件存储独立于市场制品库，不能把管理凭据下发实例 |

## Windows 回归保护

1. **先封存可复验的对照。** 当前参考是 `ef891f9be` 加未提交工作树，`zx-office@0.29.53` 候选包 SHA-256 为 `ebc2d5a7b03c991645f383605f1af36b41f64ddd4fecc5f9d9aa043808381bd1`。它有 Windows 本机 Web 打开空白编辑器的记录，不能充当完整 Windows 桌面验收。开工时另核实实际桌面安装包、预装清单、现用数据版本和上一已验收包，记录各自摘要。
2. **独立生成与发布。** 原桌面命令、Windows 插件 ID、输出目录、启动参数、默认配置、离线入口、盘符和 DPAPI 数据不迁移。新增显式 Linux 构建入口、独立暂存和制品命名空间。不得把 Linux 镜像写入 Windows 插件目录或替换预装清单。桌面未知远程配置不自动连接服务器，Linux 缺少必填配置时拒绝启动办公服务，保留其他宿主功能。
3. **保持原有安全控制。** Windows 继续使用本机来源、原生打开另存、剪贴板增强、本机模型桥和自有凭据。Linux 新增能力无法由 query、网页消息或用户输入切回桌面模式。Windows 本机 Web 预览继续走原有测试入口。
4. **每次共享改动均回归。** 单测与桌面候选包采用相同样本，对比原生对话框取消、只读和占用、外部改稿、断网、崩溃恢复、打开旧稿、三端会话、模型、AI 和预览。先留原始样本的只读副本，在隔离测试账号操作。既有问题独立登记，不能把新增差异补录成基线。
5. **能独立撤回。** Linux 下线不触碰桌面。共享变更造成 Windows 差异则停止推广候选包，继续使用已验收的签名制品和匹配清单。不得自动恢复 Git 历史、覆盖员工文件或降级未验证的数据结构。

## 网关和服务端边界

下列接口和部署角色均为建议新增。现有 zhixun-server 具备成员、员工 Key、市场与终端治理能力，不能直接推定具备 Web 员工登录、编辑代理或容器调度能力。首轮可使用仅供隔离环境的两个模拟主体。生产必须接入实际企业认证，禁用跳过登录和模拟主体。

1. 员工在智询主站认证。服务端从已验证会话解析组织、工作区和员工 ID，检查工作台授权。网关按该组合选择实例，使用受控内部身份连接 DSH。主站会话与编辑器会话分开，禁止向浏览器暴露 DSH 进程启动令牌、模型密钥或内部端口。
2. 仅编辑会话签发一次性启动票据，有效 60 秒，绑定主站登录会话、编辑器、标签、文档、受信父来源和实例代次。主站与编辑器使用不同的同站 HTTPS 域，Cookie 分域设置 Secure、HttpOnly、SameSite=Strict 和 Path=/，不设置 Domain。编辑器域首次兑换凭票据建立主体 Cookie，不要求先有该域登录态。其他主体的旧 Cookie 须先失效。票据不进 URL、日志或存储。
   主站父窗口只持有 parentProof，编辑器域只持有 tabProof。证明在内存中按会话隔离，随会话续期或作废。静态启动页不带个人数据。私有 HTTP 请求由各自域的适配器附加证明。WSS 验证 Cookie 和来源后等待首个认证帧，5 秒无有效证明就断开，认证前不转发任何业务数据。私有媒体通过认证请求取得临时对象地址，换稿时释放。主站列表按登录主体授权，单靠 Cookie 不得访问编辑会话数据。
3. 编辑器网关校验外部 Host、Origin、登录态、编辑授权和请求方法，写请求校验 CSRF。对于浏览器正常不发 Origin 的同源 GET，只允许固定静态资源或通过对应凭据和资源授权的读取。WSS 升级也要验证身份和来源。主站遵守 [DSH 公开部署约定](../../../../docs/user/guide/public-deployments.zh.md)。编辑器转发在验证之后构造内层匹配的 Host、Origin 和引擎凭据，剥离外部伪造转发头与 Cookie。内部引擎仅绑定回环，外部不能直达。禁止任意目标代理。
4. 编辑器可以保留内部路径协议，但插件交互只传不含路径的文档 ID。按标签和授权表解析到当前文档，过滤引擎原生文件通道及错误中的真实路径。原始 `host + path` 监听仅用于内部可信绑定，浏览器不得指定路径。受信绑定必须在切换目标后更新。保留语义事件与版本回执，文件监听只做对账。
5. 退出、停用、撤权、实例更换时作废票据、短会话与下载授权，关闭现有连接，停止原任务。不复用前用户的缓存或 iframe。只允许受控办公请求进入用户实例。终端、Git、任意目录、插件安装、通用 shell 和其他工作台均不随办公授权开放。
6. 生产运行采用非特权账号、只读镜像、限制网络出站和容器能力、限定可写目录与进程数。模型只能经宿主内网网关。容器管理权限放在独立受信管理进程，用户进程不挂载 Docker 控制套接字。KnowWork 示例中的关闭 Chromium 沙箱参数不得直接照搬。若目标系统无法启动所需隔离，暂停该环境投产并评审替代防护。

## 文件和会话协议

**建议接口**　既有桌面 `/api/zx-office` 继续兼容。下表概括主站 v1 资源。具体请求、状态与重试顺序按合并稿“Web 协议补充”执行。不能传用户身份或存储路径决定归属。

| 调用 | 关键输入与输出 | 失败与恢复 |
|---|---|---|
| POST /v1/office/documents | 文件流或已授权成果引用，另支持空白类型和已批准模板 ID。返回 documentId、version、displayName、expiresAt | 只接收声明与实际格式一致的内容。413 超限、422 无法解析。失败清理未完成分片，不替换活动稿 |
| POST /v1/office/sessions | 返回 sessionId、parentProof、mode、baseVersion、expiresAt。仅 edit 另发 editorOrigin、ticket、leaseEpoch | 未认证 401，越权 403 或无可见性 404。写租约被占用时 409，提供只读预览和申请接管。实例满时 503 并提供重试时间 |
| POST /v1/office/commits | sessionId、documentId、baseVersion、leaseEpoch、operationId、snapshotId。返回 documentId、version、digest、savedAt、syncState | 服务端取快照并复算摘要。基准冲突 409，租约失效停止写入。存储不足时保留已有恢复点，禁止假报已恢复 |
| GET /v1/office/operations/{operationId} | 本人回执或仍在处理的状态 | 超时先查操作。若刷新丢失操作号，按本人和文档列出最近操作找回回执，不能重新生成操作号盲写。相同号不同输入返回冲突 |
| GET /v1/office/documents/{id}/versions/{version}/download | 绑定该文档的主站会话以 parentProof 请求指定版本，返回附件流及安全文件名 | 下载失败可重试同版。过期或删除后停止提供内容，禁止缓存私有响应 |
| DELETE /v1/office/documents/{id} | 主站核对本人权限、删除确认和当前版本。保留原始授权材料和电脑原件 | 未关闭的编辑或提交返回 409。事务写删除标记、作废授权并登记清除队列后返回 202。到期或强制撤权优先阻止访问，物理清除按策略留痕 |

**文件存储**　生产建议独立加密内容存储配合事务元数据。主体、文档、版本、回执、恢复点与会话绑定分表。每个主键或唯一约束包含组织、工作区和员工归属。Grant 另绑定标签、用途、到期时间和消费状态。旧桌面 SQLite 留在原地。员工实例使用私有 profile，重建所需的会话绑定和恢复索引保存在受保护的持久卷，仅单实例挂载，不跨实例共享活动数据库。密钥按版本封装，轮换后仍能恢复旧稿。原文和模型上下文不进入运维日志。

**保存顺序**　收到保存时先验证身份和租约，写入不可变快照并核对摘要。事务内再次确认授权与基准版本，保存版本指针、操作回执及待同步记录，提交后才反馈成功。当前会话仍有效时，相同操作重试返回原回执。租约失效后重新认证查回执。未引用的快照由对账任务回收。AI 工作区同步失败单列“已保存，助手尚未同步”，重试前核对新版本。已保存文件可以直接下载，禁止用旧 AI 副本反向覆盖。会话调度先取得当前版本再允许修改。

**多标签与接管**　同一组织、工作区、员工、编辑器种类最多一个可写标签，即使打开不同文件也一样。其他标签只读预览，不创建第二个可写引擎。预览不可用时显示占用状态。接管请求由原窗口选择保存、保留恢复稿、明确放弃或取消。确认前不换稿。写租约 90 秒、30 秒续租，新持有者递增代次。失联时等租约失效，先展示最后确认版本与恢复稿再接管，旧标签恢复后只可核对最后确认的恢复点，并在重新授权后将该恢复点另存为新文档。失效租约不可重新冻结或覆盖原文件。三种编辑器可分别持有写租约。

**恢复与清理**　网络中断后旧标签保留内容并停止写入，原会话和租约仍有效才可核对版本后续写。已失效时只允许重新认证后查回执、打开正式版本或将有效恢复点另存。建议有修改时每 30 秒并在切换前提交加密恢复点，与正式版本分离。浏览器被强制关闭前未确认的输入可能丢失，界面显示最后确认时间。到期前提醒下载，待保存或冲突数据进入受控恢复流程，不能借此无限延长企业强制清除期限。审计记录主体代号、文档 ID、版本、操作、结果与用时，避免正文、路径、原文件名、Cookie 和令牌。

**删除范围**　为每个 documentId 登记内容对象、实例卷、编辑专用 DSH 会话、历史索引、预览缓存和待同步任务。清除任务携带主体、文档和删除代次，离线卷重挂后先清理再开放。删除或到期先撤销访问、停止相关 AI、使待同步操作失效，再删除该文档的工作副本及其所有历史版本、缓存、恢复点、检索项、编辑专有会话正文及同步副本。编辑专有正文不直接混写到无法单独清理的原聊天。独立另存件、已下载到员工电脑的文件、原聊天与其原有交付物分别管理，不受连带删除。清理失败进入重试队列并保持不可访问，备份到期按政策清除，恢复备份后先回放删除清单，禁止旧内容重新出现。审计只保留必要元数据。

**配额**　合成验证建议目标文件上限 64 MiB，单员工工作区 1 GiB，解压后总量 512 MiB、最多 10,000 个条目。限制同时对网关、解包和导出执行，校验实际流量、压缩展开和路径。加密、宏或不支持的格式先明确拒绝，保留原件。Word 写作材料继续执行[独立限制](../../src/word-material-limits.ts)，不能将目标文件上限套给材料。正式容量、留存和内容检查按企业批准策略收紧。

## 容量与发布

- **测量前提**　首轮建议 Ubuntu 24.04 x86_64、Node.js 24.9+、DSH 0.2.2-rc.5、受管 Chromium。Electron、Rust、Python、lxml、OfficeKit、字体和浏览器精确版本随候选清单锁定。镜像在受控构建环境准备，生产内网离线导入、检查签名与摘要。任何新下载先说明用途和估计大小并另获确认。
- **候选目标**　固定 1 MiB 含跨表公式和图表的工作簿，在记录了网络条件和配置的环境中，冷启动到可编辑 P95 ≤ 15 秒，热打开 P95 ≤ 5 秒，点击保存到正式回执 P95 ≤ 3 秒。各场景至少 30 个有效样本，另报所有失败、最慢值和样本量。大文件按 10、32、64 MiB 分档记录。候选值用于比较，尚无实测承诺。
- **容量试验**　先 1、2、5 个活跃员工，再按资源允许增加到 10 和目标并发。每档持续混合编辑至少 20 分钟，覆盖导出、模型、恢复及闲置回收。记录宿主与引擎合计内存峰值、CPU、共享内存、磁盘、冷启动队列与错误。建议预留 30% 主机资源。以满足正确性和延迟要求的实测档位设置容量，超量排队或明确重试。KnowWork 的单进程内存估计不能当作智询容量。
- **发布次序**　先部署支持旧协议的企业服务端和新增存储，再装受控运行管理、已签名镜像及匹配的插件，最后对测试组开放 Web 入口。制品绑定主机协议、插件、引擎、镜像摘要、CPU 与数据版本。Windows 不跟随 Web 灰度升级。准入条件包括授权、留存和密钥方案落地、全链路与隔离验收、目标并发、恢复演练和离线验证。
- **退出与回退**　越权、串档、覆盖原件、假成功、已确认数据丢失或 Windows 新增回归任一发生，停止新增 Web 会话，封存证据，保全在途稿件。安全事件优先撤权。退回上一已验证镜像及匹配协议，首版无旧镜像时关闭入口并提供受控取回。数据变更采用先扩展再收缩，旧组件不能安全读取时保持只读并修复，不直接回滚数据或覆盖新版本。

## 按源码入口实施

下列“现有”是本次核对过的入口。“新增”均为设计目标，须在所列任务里连同测试交付。不要直接修改 dist、runtime、打包输出中的 JavaScript，也不要把参考工程的文件复制到第二套业务项目。

### 从哪里切开桌面逻辑

| 任务 | 现有代码入口 | 精确改法与保留项 |
|---|---|---|
| T02 | O 的 `src/index.ts` 中 `apply`、`OfficeService.start/launch/close`，`src/office-skills.ts` 中 `OfficeConfig` | 原配置只含技能规则。新建独立运行配置解析器，在宿主启动时执行一次。桌面和本机预览沿用现有 OfficeService。Linux 分支注入独立运行实现。不得把现有返回字符串 URL 的方法直接改为返回结构体，避免旧调用方失效 |
| T02、T03 | O 的 `scripts/engine.mjs` 中 `adapter.transform`、`buildRuntime`，`scripts/local-only.mjs` 中 `localOnly`，`scripts/build.mjs` 的资源清单 | 将运行入口、资源定位、Web 对话框钩子、CSP 和原生程序清单改为按目标装配。共用上游模块、智询功能变换和三端渲染代码。两个目标的清单均需验证入口与资源实际存在 |
| T03 | O 的 `src/local-only.cjs`、`src/model.ts` 中 `startModelBridge`、`src/provider.ts` | 新增 Linux 入口并共用最小网络策略。保留 GENOFFICE_USER_DATA、ZX_ALLOW_MCP=0、ZX_MODEL_PORT、ZX_MODEL_SECRET、ZX_PARENT_ORIGIN 和 ZX_UNIFIED_WORD 的正确注入。只允许模型桥所需本机请求。引擎与宿主不跨网络空间，禁止以放开全部网络修复连接 |
| T04 | O 的 `src/office-start.ts` 中 `officeAddress/recentFiles`，`src/client.tsx` 中 `OfficeView.start/receive/close` | 本机保留原 `api/zx-office`。Web 首先向主站取得受信配置，按会话接口启动固定编辑器页面。重连重新取票。关闭时撤销监听、取消待决请求并释放租约。浏览器不能从接口返回的任意 URL 决定 iframe 地址 |
| T04、T05 | O 的 `src/editor.ts`、`src/sheets-editor.ts`、`src/slides-editor.ts`、`scripts/catalog.mjs`、`scripts/engine.mjs` 的预加载替换 | 三端共同检查父窗口、来源、会话和请求 ID。Linux 对嵌入状态使用主进程生成的受信标签绑定。上游 `isEmbeddedTab` 与 `embeddedTabFile` 要同步适配，不能只把 zxHost 改为 host。禁用服务端目录兜底，切换文件时注销旧监听 |
| T05 | O 的 `src/catalog.ts` 中 `chooseFile/previewPath/resolveFile/grantHistory/grantCopy`，`src/disk.ts` 中 `trackDisk/protectDisk/inspectDisk` | Web 增加授权表和文档版本表，不复用单槽 choice。Windows 保留原有本地校验。Web 禁止把 `win32.normalize` 简单替换成宽松的绝对路径判断。只查受信映射，用内部随机键存储，显示名不拼接成路径 |
| T05、T08 | O 的 `src/word-client.tsx` 中 `officeRequest`，`src/word-delivery.ts` 中 `delivery`，`src/conversation-history.ts` 中 `conversationHistory` | 聊天成果沿用已有 workspace、session、seq、index 定位事件，宿主复核归属和文件摘要。Web 转成文档 ID，列表、最近、收藏、搜索、回访统一走同一授权。不得把交付记录的本机绝对路径直接回传给浏览器 |
| T06、T08 | O 的 `src/sheet-save.ts` 中 `awaitSheetSave`，`src/editor.ts` 和 `src/slides-editor.ts` 的 save、save-as、切换分支 | 保留编辑器写入队列。在本地写入完成并确认目标未变后创建不可变快照。正式提交成功且当前修订仍对应快照，才可清除未保存标记。快捷键、工具栏、切换前保存、AI 保存共用同一出口 |
| T07、T09 | O 的 `src/history-protection.ts` 中 `historyProtection`，`src/word-sessions.ts` 中 `WordSessions`，`src/model.ts` 中 `modelEvents` | 仅 Linux 注入服务端密钥保护。桌面不更改 DPAPI 数据。Web 按编辑会话隔离临时选择和草稿。AI 开始时捕获目标版本，写入前验证租约、文档和选区仍相符，过期只保留建议，不自动写入 |

### 构建与配置合同

- 新增宿主启动变量 `ZX_OFFICE_MODE`。Windows 未设置时保留 `src/index.ts` 原判断顺序。有 `DSH_OFFICE_ELECTRON` 时按外部预览启动，否则 `DSH_OFFICE_ENGINE=1` 才启用内嵌引擎。两项都缺失时沿用原错误处理。显式模式只接受 `windows-desktop`、`local-web-preview`、`linux-web`。显式模式与平台或启动参数冲突时拒绝启动办公服务。Linux 缺少明确模式时仅禁用办公入口并报告配置错误，不能拖垮宿主其他功能。仅 linux-web 要求父来源和编辑器来源，分别来自新增 `ZX_OFFICE_APP_ORIGIN`、`ZX_OFFICE_EDITOR_ORIGIN`，必须为不同且获准的 HTTPS origin，不含路径、凭据或通配符。
- Linux 运行镜像采用固定内部目录。建议用 `/opt/zhixun/office` 安装只读引擎，`/work/profile` 作为独立 DSH_HOME，`/work/documents` 为授权工作目录，`/work/tmp` 为可清理临时区。同一员工实例独占卷与进程树。宿主验证目录归属、可写权限与真实路径，拒绝越界链接。引擎只拿自己的数据目录和已授权文件，不能把整个 DSH_HOME 或容器控制接口暴露给网页。
- T02 新增 `resolveOfficeMode(config, platform)`，只返回上述三种模式之一或带错误码的配置异常。构建与运行分离，构建目标只接受 `windows-x64` 与 `linux-x64`。对每个目标输出 manifest，记录目标、插件版本、DSH 版本、协议版本、引擎提交、原生架构、依赖与文件摘要。Linux 构建在 O 的独立、已忽略的 `runtime/linux-x64/<插件版本>/` 下暂存，使用经确认的归档位置交付。不向现有 `dist/engine` 写入。
- **T02、T03 构建输入**　先拆出可传入目标、源码根和输出根的构建函数，保留 O 的 `scripts/engine.mjs` 既有位置参数语义。它把首个参数当应用名，直接追加 `--target` 会跳过应用。Linux 入口先解析配置再加载变换模块，不能先导入会执行 Git 检查、读取模板或清空 `dist/engine` 的顶层脚本。保留 Windows 对 `scripts/dev-paths.mjs` 的默认解析。
- **T03 离线交接**　新增 `ZX_OFFICE_BUILD_INPUTS` 指向构建机只读 JSON 清单，包含 schemaVersion、target、相对根目录和 inputs 数组，每项记录 role、relativePath、revision、sha256、license。T01 在可信源机核对提交与实际文件差异，按许可导出固定归档和独立可信摘要。包括 KW 和摘取模块、智询变换、获准模板、校验脚本、Linux 依赖缓存与原生工具链、Electron、D 的 DSH Web 运行包及插件装配配置、基础镜像、字体与预览依赖。不得把 Windows 的 node_modules 作为 Linux 原生依赖。构建机从独立可信记录核对清单后，逐项核验归档，拒绝缺项、绝对路径、越界链接和摘要错误。脱离 Git 的归档走已核验来源声明，不移除 Windows 原断言。
- **T03 输出**　Docker 构建上下文只收清单允许的文件。禁网构建 Rust `apps/sheets/native/xlsx-engine` 的锁定依赖，产物用 Linux ELF `xlsx-sidecar`。暂存目录输出 `manifest.json`、`office-linux-x64.oci.tar` 和摘要清单，分别记录 OCI 镜像摘要与导出包 SHA-256。用空白实例离线导入并核对实际加载版本。签名及信任根复核归 T10。
- T03 的 `startLinuxOffice(profile, trustedOrigin, modelBridge, signal)` 返回仅宿主可见的内部地址、就绪状态和幂等 close。先建立私有目录、模型桥与虚拟显示，再启动带 `--web-server`、`--web-only` 的引擎。以内部认证探测、静态资源可读及 WebSocket 握手为就绪条件。任何一步失败按逆序释放资源，关闭操作重复执行不报错。生产镜像不复制 Windows 凭据、用户库、未审查模板或测试身份。

### 两仓怎样接起来

1. **S 负责 Web 网关和正式版本。** 新增 `src/office/gateway.ts`，由 `src/main.ts` 在显式启用时装配，使用独立的私有监听器接收来自可信 HTTPS 前置层的主站及编辑器流量，处理普通请求和 WebSocket upgrade。现有 `src/server.ts` 的 `createMarketListeners` 负责市场和员工 HTTPS。保持其默认监听、签名、认证和路径判断不变。在 S 新增的办公单测中用独立临时目录和随机端口验证默认关闭与关闭清理。禁止将办公流量挂到管理员监听器。
2. **O 负责实例内部转接。** T04 新增 `src/office-instance.ts`，与 `apply` 的生命周期绑定。实例仅向 S 开放受限私网监听，双向 TLS 验证双方服务身份。S 的实例目录固定目标、证书身份、主体与 instanceGeneration。O 比对请求绑定和本实例登记值，拒绝旧代次。O 在同一网络空间内访问回环引擎与 DSH。S 不直接访问另一实例的 127.0.0.1。停用时不监听，释放时关闭连接并清除内部凭据。
3. **D 的 Web 主站提供应用外壳。** S 负责 `/ui/` 的认证代理和 `/v1/office/` 的业务接口。D 继续使用 DSH 登录与 Host 校验。只开放主站必要资源、办公面板与获准会话操作。拒绝路径规范化后仍有歧义、未登记的方法和消息，包括 `/ui/api/zx-office`。不得透传整个 DSH 路由或通用 RPC。启动时无法限制能力就保持关闭。
4. **两仓以同一协议验收。** S 新增 `packages/protocol/src/office.ts` 定义版本 1 的报文和运行时校验，O 新增 `src/office-contract.ts` 只处理客户端所需字段。S 提供合成成功和拒绝样本，O 在 `tests/office-contract.test.mjs` 回放同一份已固定摘要的样本。跨仓验证时逐个比对样本摘要，日常测试和发布包不得依赖相邻仓库存在。主版本不匹配时拒绝新建 Web 会话，桌面旧协议不受影响。

#### 从无 Cookie 到首个编辑窗口（T04）

1. 前置层只负责 HTTPS、两个固定 Host 和 WebSocket 升级，覆盖外部转发头。S 的 `src/office/gateway.ts` 路由主站和编辑器域。拟新增服务端配置 `ZX_OFFICE_GATEWAY_ENABLED=1` 才启用，`ZX_OFFICE_GATEWAY_CONFIG` 指向服务端只读配置，声明私网绑定、双域、可信前置地址、身份提供方、实例目录、证书引用和协议版本。缺项拒绝办公流量，不能改变市场与管理监听。B 阶段由 S 的 `test/fixtures/office-auth.ts` 在隔离测试进程提供两套独立测试登录，凭据映射固定主体。正式包排除该入口。T07 通过企业认证回调建立主站会话，绑定主体和登录代次。访问 `/ui` 规范化为 `/ui/`，页面未认证转登录，API 未认证返回 401。
2. S 查实例目录，实例内的受信启动器在 DSH 启动时通过私有进程通道把引导信息交给转接层，O 用受保护的 DSH 启动信息代兑根入口会话，按登录会话和实例代次隔离保存内部 Cookie。遵循 D 的 `packages/bundle/web-app/src/startup.ts` 和公开部署约定，配置 `--no-open`、`--public-url` 与 `--trusted-host`。转入 DSH 时剥离 `/ui/` 挂载前缀，保留已校验的外部 Host。内部启动地址、重定向凭据、Set-Cookie 不外发。不得把浏览器 Cookie 发给引擎。
3. DSH 装载 O 的 `src/client.tsx` 中 `main` 面板，单办公插件也必须有可达入口。由 O 的 `scripts/build.mjs` 在 Linux 客户端构建时注入固定传输类型，宿主启动时校验清单、运行模式与客户端一致。仅 Web 调用主站 `GET /v1/office/bootstrap`，返回 protocolVersion、appOrigin、editorOrigin、capabilities、limits、retention 和 csrfToken。匹配预配来源后才显示功能。所有主站写请求要求精确 Origin、主站会话和 X-CSRF-Token。未启用、合同不符或认证失败时显示原因，禁止尝试原桌面接口。Windows 不发此请求。
4. 父窗创建 edit 会话后，加载固定 editorOrigin 的 `/office/start`。子窗发 ready 和一次性随机 nonce，父窗核对 event.source、event.origin 和当前 iframe 后，用精确 targetOrigin 回送 nonce、sessionId、ticket。子窗同样核对父窗、来源和 nonce，向本域兑换。S 校验票据绑定的主站会话仍有效、编辑器 Origin 及消费状态。私有响应使用 `Cache-Control: no-store`。动态编辑内容不放入浏览器持久缓存。
5. 仅 WSS 断开且会话有效时用原内存证明重连并重新核对绑定。仅 iframe 刷新时父窗凭有效证明 `POST /sessions/{id}/ticket`，撤销旧票、子窗证明与连接，再走握手。整页刷新丢失父证明时重新登录或沿用有效主站会话，先查操作及恢复点，旧租约未到期不得强抢。退出或切账号时 S 递增登录代次、撤权并断开双域连接，O 清理内部 Cookie，前端清除 iframe、对象 URL、搜索及模型状态。浏览器后退须重新检查会话，禁止显示前用户内容。

#### 内部调用和浏览器权限（T04–T09）

| 调用方向 | 允许的操作与校验 | 拒绝条件 |
|---|---|---|
| S → O 私有通道 | 每次绑定 requestId、主体、instanceGeneration 和动作。文档动作再带 sessionId、editor、documentId、mode、baseVersion，写入另带 leaseEpoch。ready 返回代次与能力。open 接收 S 已核验的版本流与摘要，O 复算后写私有随机工作文件，返回绑定及初始 editRevision | 客户端不能设置内部头、地址、路径或调用此通道。主体、版本或摘要不一致禁止绑定 |
| 父窗 ↔ iframe | 消息固定带 protocolVersion、sessionId、requestId 和动作。每次校验精确来源、窗口、活跃绑定和消息结构。菜单、快捷键、AI 保存都发 saveIntent，父窗请求 flush，子窗排空写队列后答 flushed 和 editRevision。冻结完成或失败用对应 requestId 解锁 | 请求超时保留未保存状态。关闭或换稿时撤销挂起请求。错窗、迟到、重复应答不得更新当前稿 |
| S → O 冻结与释放 | freeze 传 operationId、purpose 和预期 editRevision。O 在同一编辑队列内核对受信工作副本修订并生成不可变对象。readSnapshot 仅按本次内部句柄回传字节，S 复算摘要再持久化。release 按原绑定幂等释放监听、流、句柄与工作副本 | 修订不符返回 409 REVISION_CHANGED，重新 flush。旧 release 不能关闭新绑定。冻结期间的新输入保持脏标记 |
| 编辑器 HTTP 与 WSS | T04 在 O 的 `scripts/engine.mjs` 对锁定 KW 的 `apps/shell/src/web/index.ts`、`bridge.ts`、`embedded-files.ts`、`tab-registry.ts` 做 Linux 专用变换。公开资源按清单读取。私有媒体只取已绑对象。逐条检查 invoke、send、事件方向、通道、参数与当前授权，二进制帧同样检查。T04 限空白编辑，T05 加本稿读写，T08 加只读材料，T09 加获准模型操作 | 禁止任意 IPC、外部 URL、壳命令、按路径读写、原生上传下载及跨标签广播。无法解析的帧拒绝。撤权或换稿关闭旧连接。preview 不建立编辑器 WSS |
| O 客户端 → S | 将 `src/office-start.ts`、`src/client.tsx`、`src/preview.tsx`、`src/word-client.tsx` 四处直接请求统一走模式适配器。对照 `src/index.ts` 与 `src/word-sessions.ts` 逐项登记。T05 接 catalog、打开、版本与成果引用。T08 接 readOnly、renderAttachment。T09 接历史、技能、模型、会话和成果卡。Web 偏好按主体隔离，退出清除临时值 | 未接入的功能通过 capabilities 关闭。不得直接转发 op 或信任 DSH 的 workspace、session、seq、index 作为企业主体。saved 只接受正式回执触发，禁止客户端伪造保存成功 |

### Web 协议补充

以下均为待实现的 v1 约定。具体文档、会话、提交、查回执、下载及删除接口见“文件和会话协议”。除特别注明外，路径相对主站 `/v1/office`，主体来自受信会话。下节四个场景中的简写路径也沿用这一前缀。成功时返回 JSON 或已声明的文件流。失败返回 code、可展示的 message、requestId、retryable，严禁返回堆栈、磁盘路径和内部地址。

**请求约定**　会话操作由主站父窗携带 X-Office-Parent-Proof，未在路径中标明会话的请求同时带 X-Office-Session-Id。登录后可不带旧证明查询本人的文档列表、操作和恢复点元数据。新建文档、创建会话和恢复另存需当前登录与防伪校验。编辑器域私有 HTTP 带 X-Office-Tab-Proof。WSS 首帧提交 sessionId 和 tabProof。证明不可互换。私有对象先检查主体、当前权限、删除和到期状态，再返回数据。

| 数据项 | 共同约定 |
|---|---|
| 身份与类型 | 服务端从登录态取得 organizationId、workspaceId、userId。editor 只取 docs、sheets、slides，分别匹配 DOCX、XLSX、PPTX。tabId 由每个标签随机生成，只用于关联，不作为身份 |
| 资源标识 | documentId、sessionId、operationId、snapshotId 均为不含路径的 UUID。documentId、sessionId、snapshotId 由服务端签发，operationId 由发起方每次新操作生成，超时重用。浏览器只收到本次授权所需标识。上传的 displayName 仅展示 |
| 版本与时间 | version、baseVersion、leaseEpoch 均为正安全整数。首版为 1，版本按文档单调递增。digest 为服务端复算的文件 SHA-256 小写十六进制。时间采用 UTC ISO 8601。syncState 取 pending、synced 或 failed，独立于正式保存结果 |
| 数据归属 | 创建、查找、更新、下载、回访均绑定组织、工作区、员工。授权表追加 sessionId、tabId、editor、documentId、用途、代次及有效期。跨主体对象统一 404，不区分不存在和不归属。未登录 401，已登录但操作不允许 403 |

| 动作 | 输入、结果与错误 |
|---|---|
| POST /documents | 带 operationId。上传用 multipart 的单个 file 和 editor。JSON 的 source 取 blank、template、delivery 或 copy，分别传 editor、获准 templateId、已核实成果坐标或当前 edit 会话中 purpose=copy 的 snapshotId。copy 还需原会话证明、基准与租约。成功 201，新文档从版本 1 开始。取消或校验失败不切稿 |
| GET /documents | 仅返回本人可见的最近记录。响应 items 与 nextCursor，每项仅含 documentId、editor、displayName、version、updatedAt、expiresAt。游标绑定主体，不能用来跨用户翻页 |
| GET /sessions/{id}/preview | 凭父证明读取所绑文档和已确认版本的只读渲染结果，禁止执行主动内容。T05 至少返回版本、预览可用性和授权下载入口。T06 验证 XLSX 可查看，T08 扩展其他格式。转换失败显示占用与重试，不启动可写引擎 |
| GET /documents/{id}/versions | 凭该文档的父证明分页获取可见版本、摘要、时间和来源标识。下载路径中的版本必须在授权范围，preview 仅可下载所绑版本。指定历史版本时创建 preview 会话并传 version。历史预览不能覆盖当前文档头 |
| POST /sessions | 输入 documentId、editor、tabId、mode、requestId。edit 竞争本人该类编辑器唯一写租约，冲突 409 LEASE_BUSY。preview 只绑定已确认版本，允许受限预览和下载，不能冻结、另存未保存稿、写材料或运行写入工具。返回字段见资源表。T04 仅使用预置空白测试标识 |
| POST /v1/office/exchange（编辑器域） | 仅 edit。输入 ticket、sessionId，原子消费一次，返回 tabProof 与 expiresAt。首次兑换用精确 Origin 和票据防伪，不依赖主站 Cookie 跨域发送。重复、过期或错代均拒绝。响应丢失由父窗重新取票，禁止重放旧票 |
| POST /sessions/{id}/renew 与 DELETE /sessions/{id} | 两种模式均用父证明，每 30 秒续期，会话有效 90 秒。edit 另需 leaseEpoch 并原子续写租约。preview 不携带租约。返回 expiresAt 及待处理接管信息。仅释放本会话，重复释放不得影响后来者。若有待决保存先查回执，未保存稿按接管规则处理。旧代次新写入返回 409 LEASE_STALE |
| POST /sessions/{id}/snapshots | edit 发送 operationId、baseVersion、leaseEpoch、editRevision 和 purpose。commit、copy、recovery 三选一。服务端按授权冻结，返回 snapshotId、digest、editRevision。recovery 另返回 recoveryId、confirmedAt、expiresAt，不更新正式版本。不可跨用途消费 |
| POST /commits 与 GET /operations/{operationId} | 提交带 documentId、sessionId、baseVersion、leaseEpoch、snapshotId、operationId。成功 200。查询仅需当前本人权限，返回 status。处理中 202，已准备或有最终结果 200，未受理或不可见 404。任何 404 都不得触发换号盲写 |
| GET /operations | 按登录主体和更新时间倒序分页返回创建类操作的 operationId、类型、状态、结果 documentId 和时间。用于上传、导入或另存响应丢失且浏览器尚无新文档 ID 的情形。不能靠同名文件判断成功 |
| T09 主站会话与模型 | GET /sessions/{id}/models 和 GET /sessions/{id}/skills 限定当前可用项。POST /sessions/{id}/runs 绑定模型、用途、选区和输入版本，返回 runId。GET /sessions/{id}/runs/{runId} 返回本人任务进度或结果，DELETE 同路径幂等取消。每次检查父证明与 edit 绑定，撤权后拒绝迟到结果。主站 GET /documents/{id}/history 只列本人授权的历史摘要，阅读正文须再核对文档会话 |

#### 写入顺序和重试判定

1. **编号与阶段。** 一次保存或另存用一个 operationId。S 以主体和 operationId 唯一定位操作，状态为 preparing → prepared → committing → committed，确定失败记 failed 和原因。准备和提交分别存规范化业务负载摘要，含动作、目标、版本、租约及相应阶段的修订号或快照 ID，排除凭据、时间和 requestId。同阶段换载荷或跨用途复用返回 409 OPERATION_REUSED。普通上传、空白、模板、成果导入、恢复另存和单独恢复点各用独立操作号，单步提交。续租、换票、释放和接管按会话、requestId 与代次去重，不复用保存号。
2. **查回执与重试。** GET 查本人历史回执不依赖旧租约。POST 必须先通过当前会话和写租约检查，旧租约即使原操作已成功也拒绝再次提交。有效会话重放同阶段同负载时，先返回该阶段已有结果，再考虑新写入的版本条件。成功回执中的 documentId、version、digest、savedAt 不变，syncState 单独查询当前值。响应丢失先查原号。202 继续查询，prepared 只允许原有效窗口明确重试原提交。404 须先重新确认访问权和原号仍在去重保留期内，再用原负载重试。无法判定时保留稿件，展示待核对，禁止自动新建版本。
3. **提交。** S 持久化不可变字节并复算摘要，事务内复验当前授权、代次和基准，按期望版本更新文档头，同时写版本、回执和待同步记录。并发相同基准只允许一个不同操作成功。成功后更新当前会话 baseVersion。编辑期间又有输入时，只确认已冻结的修订，后续输入仍显示未保存。下一次保存用最新确认版本和新操作号。另存先确认新文档和回执，再由员工决定是否切换，失败或取消保持原目标和脏标记。
4. **中断。** 基准冲突返回 409 VERSION_CONFLICT，保留本稿并提示取回当前版。发生冲突的快照登记为恢复点后只能另存新文档。空间不足返回 507 STORAGE_FULL，服务不可用返回 503 STORE_UNAVAILABLE。进程重启按持久化操作与版本记录对账。查到正式记录则补齐回执，只有冻结对象时保留为可恢复数据，缺少字节时明确失败。保留期内未确定结果不得回收操作键或盲目重做。清理任务不得删除正式版本、有效恢复点或在途操作仍引用的对象。

#### 接管和恢复接口

| 顺序 | 约定 | 竞争和异常 |
|---|---|---|
| B 申请 | B 先为目标建立 preview。以该会话父证明 POST /sessions/{id}/takeovers，带 requestId，返回 takeoverId、pending、expiresAt。S 绑定申请会话、目标文档和同类编辑器当前租约代次。A 通过 renew 获得请求，B 凭自己的证明 GET /takeovers/{takeoverId} 看状态 | 只能申请同一主体下的同类编辑器。A 与 B 可打开不同文件。每个代次最多一个待处理请求，第三标签返回 409 TAKEOVER_BUSY。重复请求返回原状态，不披露另一文档内容 |
| A 决定 | A 用原 edit 证明和租约 POST /takeovers/{takeoverId}/decision。decision 为 deny、saved、recovered 或 discard。saved 核验最新修订的正式回执，recovered 核验最新有效恢复点，discard 须明确二次确认放弃当前未保存输入 | deny 保持 A 可写。S 在同一编辑队列暂停变更并复核修订及在途任务，不符时不释放。仅已确认的决定可以交接。B 取消用其证明 DELETE /takeovers/{takeoverId}。请求过期本身不转让租约 |
| B 接手 | 同意时 S 在事务内核对 A 代次、B 仍有效及目标可写，失效 A 并为 B 预留新代次。B 在 30 秒内用 preview 证明、takeoverId 和 requestId POST /sessions/{id}/claim，原子换成新 edit 会话并取新票。重试不得再次增代 | 关闭 A 的旧连接并解除旧绑定后才能打开 B。预留超时释放。A 失联时须等写租约超时，再由 B 查看授权恢复信息、确认后重新竞争 edit。按数据库时间和唯一键裁决，竞争失败继续只读。跨文件时 A 的恢复点只归 A 原文档 |
| 查恢复稿 | GET /documents/{id}/recoveries 只列本人未过期 recoveryId、baseVersion、editRevision、digest、confirmedAt、expiresAt，按时间倒序带 nextCursor。准备完成未提交的快照须先登记为恢复点才能另存。用下表 copy 接口创建独立文档 | 浏览器不持久化正文、证明或快照访问权。无有效点明确显示最后确认的版本和时间，不把旧标签内存当作服务器恢复点 |

**T05 与 T07 的分工**　T05 用合成数据、独立的 Node SQLite 事务元数据和隔离测试卷实测跨进程重启。存储适配器对外提供读取当前版本、冻结快照、按条件提交、查回执和清理。T07 接入批准的正式事务库、对象存储及密钥管理。唯一键分别覆盖主体与文档、主体与文档及版本、主体与 operationId。写租约唯一键覆盖主体与 editor。删除先撤权、再排队清理，恢复备份时重放删除记录。不得将测试身份或合成密钥带入生产。

**T07a 和 T07b 的验收分界**　两者沿用 T07 文件与测试。T07a 用可控身份、测试密钥、合成版本和模拟编辑记录验证撤权、单写、崩溃恢复、删除与重放。配合 T08 的通过记录推进 T09。T07b 要在获准环境核实身份签发方、工作区授权与停用通知来源、正式存储和迁移版本、密钥提供方与轮换、保留与备份期限、实例分配与出站策略。逐项记录配置来源、验证结果与责任方，秘密值只走服务端密钥通道。缺少任一输入不能以临时默认值放行。T09 生成真实结构的合成业务记录后，在 T07b 环境重跑撤权、删除和旧备份还原，再签收企业数据保护。

**按依赖开发**　网关用测试专属的两名员工、固定实例与可控时钟。模型使用现有内存流模拟开始、迟到、取消和失败。用临时目录模拟只读、磁盘满和持久卷重挂。模拟能证明状态机和错误分支，实际浏览器、WSS、Linux 进程、目标 Office 应用和企业身份仍需单独验收。

### 四个不能靠默认行为处理的场景

| 任务和测试 | 实现约定 | 必须观察到的结果 |
|---|---|---|
| T05、T06 · staleTabCopyOnly | 存在未保存改动且选择保留时，在旧租约仍有效时冻结加密恢复稿，成功后才释放。冻结失败则保持原窗口，除非本人明确放弃。失联接管只读最后成功的恢复点，不等旧租约过期后补造写授权。旧标签重新认证后可向主站 POST /documents/{id}/recoveries/{recoveryId}/copy，携带 operationId。服务端复核本人、来源文档与恢复点有效期，只能创建新文档 | 仍有本人访问权时，旧租约提交返回 LEASE_STALE，已成功的操作可用 GET 查回执。恢复另存得到不同 documentId，新持有者内容不变。没有恢复点时显示最后确认时间，不承诺找回未同步内容。已删除或撤权时拒绝另存 |
| T05、T07 · recoverOperationAfterReload | 客户端在冻结快照前生成 operationId，用同一号串联冻结和提交。S 在返回 snapshotId 前写入准备记录。首次正式提交再将该号绑定到唯一提交负载。首次连接、换机或刷新后，登录主体可 GET /documents/{id}/operations?limit=20，按更新时间倒序取本人的准备中、待确认和最近已完成操作，分页继续。只返回操作号、状态、版本、摘要和时间，禁止返回快照访问权或旧票据 | 模拟服务端已提交但响应丢失，清空浏览器上下文再登录。通过文档操作列表找到原回执，只出现一个版本。准备完成但从未提交的快照只提示恢复，不自动提交。响应丢失后即使已接管，新窗口也只能查原回执，不能代替旧窗口重放原提交。并发检索也不能越权 |
| T08 · materialCannotBecomeTarget | 新增 POST /sessions/{id}/materials，主体及 parentProof 验证后以单份 multipart 文件或已授权成果坐标创建只读 materialId。purpose 取 preview 或 writing。GET /sessions/{id}/materials/{materialId} 只返回授权预览，DELETE 同路径移除关联和专用缓存。仅 edit 可管理关联。授权始终绑定当前目标、会话和用途，换稿、撤权、删除或到期后失效 | 文本型 PDF 与 TXT 可以只读查看。Word 写作材料沿用 O 的 src/word-material-limits.ts，仅简单 DOCX 和 UTF-8 TXT，最多 12 份、各 4 MiB。PDF 不自动升级为写作输入。材料不得进入目标最近列表、取得写租约或作为 documentId、snapshotId 提交。原始聊天附件不被连带删除 |
| T09 · rejectLateEditAtSamePosition | 三端编辑适配器维护当前打开实例的 editRevision。每次正文、格式、表格、幻灯片或备注变更以及撤销重做都递增，单纯移动光标不递增。发起 AI 时冻结 documentId、sessionId、leaseEpoch、baseVersion、editRevision、选区定位和选区内容摘要。在真正应用时于同一编辑队列内再校验。换稿重新建立绑定并作废旧任务 | 人工对同一位置做等长替换且尚未保存，即使正式版本和选区坐标相同，迟到 AI 结果也不能覆盖。保留可核对的建议，要求重新选区或重新发起。保存快照返回后若修订号前进，仍显示未保存 |

### 跨仓联调顺序与测试边界

1. T04 先在 S 创建可注入的身份、时钟、实例目录和请求转发接口，使用两个不同员工、一个错误工作区和同名文档的合成样本。验证默认未启用时原市场服务仍可用。再让 O 对同一成功与失败报文运行合同测试，最后用受信测试域和真实 WSS 联调。内部实例地址只能由服务端目录产生，前端配置只含允许公开的来源和协议版本。
2. T05 使用两种故障注入点，分别在“快照完成但事务未提交”和“事务完成但响应未送达”中断。在新进程里重开同一测试数据卷确认前者无虚假成功，后者能找回原回执。T07 用正式存储适配器复跑相同测试，核实数据库、对象与删除记录一致。
3. T06 的验收工具需明确区分浏览器自动化与人工核对。无真实证书、远程机器、Excel 或程序依赖时，输出具体未覆盖项目，不能改用文件存在性、模拟服务或本机回环截图替代。T08、T09 沿用同样的样本目录与脱敏证据格式。
4. T10、T11 同一批次固定 D 与 S 的提交、运行镜像摘要和测试数据版本。恢复或撤回后再读一份撤回前创建的文档并核对摘要。首次上线没有已验收旧版时，停止新会话并保留受控取回通道。

#### 验收工具的执行条件和结果

- **T06 新增**　O 的 `scripts/linux-web-check.mjs` 在独立于 Linux 服务器的浏览器机器运行。在 O 增加 `tests/linux-web-check.test.mjs`，先测拒绝未授权目标、无证书信任、同机冒充远程、缺样本和无结果。新增 `ZX_OFFICE_CHECK_CONFIG` 指向仓库外受控 JSON。必填 environmentId、appOrigin、editorOrigin、serverHostId、clientHostId、browserExecutable、fixtureRoot、evidenceDir、accounts、expectedRelease。accounts 仅含两名合成员工的代号和受控凭据引用，expectedRelease 含 D、S 版本及镜像摘要。与独立的获准测试目标清单和服务器实际身份比对，不能只信配置自报。禁止关闭 TLS 校验、自动下载浏览器或向正式环境注入故障。
- **分套运行**　excel 负责真实编辑、回执及重建回访，isolation 用两个独立浏览器上下文和同一账号的双标签，另在同一上下文退出换人。documents 做 Word、PPT 和只读预览，ai 分开记录模拟、开发实模及企业实模，recovery 覆盖断网、服务重启、存储故障和回退。可用界面自动化触发与观察，必须标明操作者。禁止脚本绕开界面直接调用保存或代替员工实机验收。实例重建、磁盘满与回退由隔离环境管理端按 runId 执行并留证，浏览器不得持有管理权限。
- **产物与退出状态**　每次在 evidenceDir 下按 runId 独立输出 result.json，记录 suite、caseId、需求号、环境与版本、样本摘要、预期、实测、耗时、版本回执摘要、证据相对路径、状态。0 只代表该套自动断言全部通过，1 表示断言失败，2 表示缺输入、跳过、零样本或未连到目标。验收另附人工动作、实际 Office 打开结果和未覆盖项。结果不得包含身份凭据、真实文件名、内部地址、正文或原始网络包。
- **T10 新增**　O 的 `scripts/verify-linux-release.mjs --offline` 从 `ZX_OFFICE_RELEASE_DIR` 读取 T03 的三类产物及签名，用独立配置的 `ZX_OFFICE_TRUST_ROOT` 离线验签，再复核导出包、镜像、宿主、插件、CPU 与协议。信任根不能从待验包内取。S 的 `scripts/office-capacity.ts --profile pilot` 使用同批环境标识和获准目标清单，另需目标并发、资源上限、允许的故障动作和停止条件。未核准目标并发只能报告已测档位。冷启动从无实例时点击打开到可编辑，热打开从实例已就绪时点击打开到可编辑，保存从点击至正式回执。按档位和路径分别升序取第 ⌈0.95 × n⌉ 个有效样本，失败和超时单列。每档满足样本量、持续时间、正确性、无意外失败及批准的时延和资源上限才算通过。预期超额拒绝单列。未批准门槛只报测量结果。

## 实施步骤

以下按 T01 到 T11 列出文件、修改方法、测试用例和命令。标为新增的脚本需在对应任务完成后运行。

### 全局约束

- 下文 O 表示客户端 `plugin-project/zx-office/`，D 表示 `zhixun-desktop/`，S 表示 `zhixun-server/`。各路径相对所标目录。标为“新增”的文件、工具与命令是该任务的交付物，创建后才可运行。两仓按提交范围独立验收。
- Windows 默认模式、桌面包、原生程序、旧数据和离线工作流受保护。生产必须显式选择 Linux Web。Windows 本机 Web 仅作辅助测试。改动共享行为前先固定 Windows 对照。任务执行前核对工作树，保留当前未提交的办公改动和并行任务。
- 仅在已授权环境使用合成材料或明确获批的样本。先用现有依赖、缓存、离线输入。缺少镜像、浏览器或依赖时列出用途和预计大小，确认后再下载。模型联测仅用合成内容。不得上传真实办公资料、测试目录、凭据或外部参考仓。
- 每项先写能证明缺口的自动化测试，记录故障符合预期后再实现。基线采集本身以完整性校验为准。下列断言为验收规格，不是已存在的测试。每项完成后复测受影响桌面路径并审查差异。分别按范围提交、形成可独立撤回的变更，重大改动按授权备份。
- 在每个受影响仓库运行 `node scripts/check-design-sync.ts --staged`，交付前以本轮首个提交的父提交作为 `--base` 的实参再检查。同步需求、架构、测试记录、版本与影响范围。数据持久化改变时同步 S 的 `docs/production-storage.zh.md`。每阶段检查临时进程与构建目录，只清理可确认归属且无用的产物。

### 特别复核的五个场景

| 场景 | 期望 | 所属任务 |
|---|---|---|
| Windows 断网且没有 Linux 配置 | 旧档案和本机文件仍可编辑、保存和回访 | T01、T02 |
| 已在服务器保存，响应返回前断网 | 重新查询原操作只得一个已提交版本 | T05 |
| A 标签选文件，B 标签随后选择另一份 | 选择凭据彼此独立，错误标签、重放和退出后被拒。同类编辑器只有一个可写，另一标签先预览 | T04、T06 |
| 旧租约的 AI 结果在另存或换稿后到达 | 不写入新目标，人工内容保留 | T09 |
| 回收恰逢导出、模型调用或磁盘写满 | 暂缓回收或进入可恢复状态，不显示虚假成功 | T07、T10 |

### A　保护 Windows 基线

#### T01　建立可重跑的桌面与来源对照　R01、R12

**文件**　O 新增 `docs/verification/OFFICE-DUAL-RUNTIME.md`、`scripts/check-office-inputs.mjs`、`tests/office-inputs.test.mjs`。核对 `scripts/dev-paths.mjs`、`scripts/upstream.mjs`、`scripts/engine.mjs`、`scripts/candidate.mjs`、`scripts/package.ps1`、`scripts/desktop-test.mjs` 和现有预装清单。测试结果与制品留在本机验收目录。

- [ ] 建立 `rejectsWrongEngineInput`，将合成清单中的引擎提交、转换输入或制品摘要改一项，要求拒绝并点名该项。先记录缺检查器，再以错误输入拒绝、正确输入通过核实断言。
- [ ] 创建只读输入检查器，输出桌面包与插件版本、Git 基线和当前差异标识、五份补丁、摘取模块、原生架构、工具版本、许可证和摘要。用本机可信清单作对照，不把敏感路径写进仓库。
- [ ] 在 O 运行 `node --test tests/office-inputs.test.mjs`、`node scripts/check-office-inputs.mjs`、`npm.cmd test`。按合并稿“Windows 候选核验与补齐”核对改前配套记录，再运行相应的 `node scripts/desktop-test.mjs`。缺包或不匹配时不得以发布版冒充对照。
- [ ] 用合成样本记录桌面打开、另存取消、只读、占用、第三方改稿、退出恢复、原件摘要、成果卡、回访、AI 中断与 Windows 原生 Office 打开结果。留存实际使用中的已验收包与可回退清单。现状异常单列并判断是否影响后续对照。
- [ ] 只提交检查器、测试和无敏感信息的验收索引。缺少可信 Windows 对照时不得开始共享实现改动。

#### T02　显式运行模式与独立构建　R01、R02

**文件**　O 新增 `src/runtime-mode.ts`、`scripts/build-target.mjs`、`tests/runtime-mode.test.mjs`。修改 `scripts/dev-paths.mjs`、`scripts/engine.mjs`、`scripts/build.mjs`、`scripts/local-only.mjs` 和 `src/index.ts`，保持 `scripts/pack.mjs` 的桌面校验。

- [ ] 新建 `desktopDefaultUnchanged`、`linuxRequiresExplicitConfig`、`linuxCannotOverwriteDesktop`。断网 Windows 无配置仍走桌面，已有本机 Web 预览可用。合成恶意 query、非法目标目录和不匹配平台必须拒绝。用隔离目录断言构建输出互不覆盖。T02 先验证模拟写入和目录保护，T03 再验真实 Linux 产物。
- [ ] 定义宿主配置选择器 `resolveOfficeMode(config, platform)`，结果限定为 `windows-desktop`、`local-web-preview`、`linux-web`。不得从请求体和页面推断。仅 Linux 运行入口要求可信域、用户目录和内部连接配置。
- [ ] 构建目标区分 `windows-x64` 与 `linux-x64`，共享变换只登记一次。Windows 保留当前命令，Linux 输出至受控独立暂存目录。写文件前检查绝对路径、目录联接和重叠。生成包含插件、引擎、协议与平台的候选清单。
- [ ] 在 O 运行 `node --test tests/runtime-mode.test.mjs tests/local-only.test.mjs` 与 `npm.cmd test`。使用隔离候选目录按[现有构建验收](OFFICE-VERIFICATION.md#复验入口)核对文件集和桌面启动。记录 Windows 交付物摘要供 T03 复核。
- [ ] 提交平台选择与构建防护。先核对默认路径不变，再放行 B。

### B　用合成 Excel 验证 Linux 远程编辑

#### T03　可复现的 Linux 引擎和私有运行实例　R01、R02、R07、R12

**文件**　O 新增 `deploy/linux/Office.Dockerfile`、`deploy/linux/entrypoint.sh`、`scripts/build-linux.mjs`、`src/linux-runtime.ts`、`src/linux-entry.cjs`、`tests/linux-runtime.test.mjs`。调整 `scripts/build-target.mjs`、`scripts/dev-paths.mjs`、`scripts/engine.mjs`、`scripts/build.mjs`、`scripts/local-only.mjs`、`src/index.ts`。保持 Windows 的 `scripts/sheets-engine.ps1` 独立。

- [ ] 写 `rejectsWrongSidecar`、`inheritsDisplayOnlyOnLinux`、`engineExitReleasesPort`。先证明当前 EXE、环境过滤和 Linux 目录缺口。
- [ ] 实现 `startLinuxOffice(profile, trustedOrigin, modelBridge, signal)`，只在实例内部返回引擎地址与关闭句柄。Linux 按 T01 清单构建 xlsx-sidecar、智询版引擎、插件及 DSH 运行环境。固定离线依赖和架构。编译器、原始参考工程和测试材料不进运行层。
- [ ] 用非特权账号、受控运行目录、虚拟显示和进程回收器启动。检查 Node SQLite、Rust ELF、字体、Python 隔离模式与 lxml，限制内部端口。保留本机模型桥和父子进程关系。启动超时、引擎崩溃或依赖缺失时清理本轮资源并报告明确故障。
- [ ] 在隔离 Linux 构建机先按合并稿“构建与配置合同”核对 `ZX_OFFICE_BUILD_INPUTS` 与独立可信摘要，再在 O 运行新增的 `node scripts/build-linux.mjs --target linux-x64 --offline`、`node --test tests/linux-runtime.test.mjs`。离线构建失败不得自动联网。用真实引擎打开合成空白三端，验证 XLSX 原生读写、退出重启和残留进程。记录镜像摘要和共享内存峰值。复核 T02 的 Windows 交付物摘要不变。
- [ ] 提交 Linux 专属入口与回归测试。只做到进程就绪不能申报远程编辑可用。

#### T04　连接远程浏览器并隔离两名员工　R02、R05

**文件**　S 新增 `test/fixtures/office-auth.ts`、`src/office/access.ts`、`src/office/instances.ts`、`src/office/proxy.ts`、`src/office/gateway.ts`、`packages/protocol/src/office.ts`、`test/office-gateway.test.ts`、`test/office-contract.test.ts`。由 `src/main.ts` 显式启用独立办公监听器，保留 `src/server.ts` 的市场监听行为。O 新增 `src/office-instance.ts`、`src/office-contract.ts`、`tests/office-contract.test.mjs`、`src/office-origin.ts`、`src/web-session.ts`、`tests/office-origin.test.mjs`，调整 `src/index.ts`、`src/office-start.ts`、`src/preview.tsx`、`src/word-client.tsx`、`src/client.tsx`、`src/editor.ts`、`src/sheets-editor.ts`、`src/slides-editor.ts`、`scripts/engine.mjs`。

- [ ] 以两个合成主体验证 `firstLoginWithoutCookie`、`switchAccountClearsFrame`、`rejectUnknownBridgeFrame`、`ticketSingleUse`、`noCrossUserRoute`、`rejectUntrustedFrame`、`logoutClosesSocket`。加入 60 秒过期、请求转发头伪造、相同来源错误窗口、重启旧实例、WSS 断开及重连。记录现状 HTTPS 请求被插件拒绝。
- [ ] 从可信会话派生组织、工作区和员工，分配独立运行实例和 profile。B 阶段使用受控静态实例清单和仅测试身份提供方，禁用互联网访问，模拟登录代码不得进入正式镜像。主站与编辑器分别校验外部请求，内部受限转发统一处理资源和 WSS。主站登录 Cookie 只认主体，标签内存证明绑定文档会话及实例代次。验证只带域 Cookie 而缺少标签证明时，私有媒体、文件、WSS 均不能访问。
- [ ] 实现方案中的会话创建、票据兑换、标签绑定和撤销。为引擎和 DSH 分别保管内部令牌，禁止将进程 URL、内部 Cookie 或路径传给浏览器。三端共同核对可信窗口和来源。错误登录不得回退到桌面或匿名访问。
- [ ] S 运行 `node --test test/office-gateway.test.ts test/office-contract.test.ts`，O 运行 `node --test tests/office-origin.test.mjs tests/office-contract.test.mjs tests/local-only.test.mjs`。从另一台机器经 HTTPS 打开三端，核对字体、媒体、连接、断线重连、两个账号及无其他工作台的入口。保留脱敏网络结果。
- [ ] 分仓提交并记录兼容次序。若缺少可信主站会话，保持合成验证范围。

#### T05　浏览器文件、工作副本和可重试保存　R03、R04、R05、R06

**文件**　S 新增 `src/office/leases.ts`、`src/office/operations.ts`、`src/office/documents.ts`、`src/office/versions.ts`、`test/office-versions.test.ts`。O 新增 `src/web-files.ts`、`src/office-grants.ts`、`tests/web-files.test.mjs`，扩充 T04 的协议样本和两仓合同测试，调整 `src/office-instance.ts`、`src/web-session.ts`、`src/word-client.tsx`、`scripts/engine.mjs`、`scripts/catalog.mjs`、`src/catalog.ts`、`src/disk.ts`、`src/home.tsx`、`src/sheets-main.ts`、`src/word-delivery.ts`、`src/conversation-history.ts`、`src/history-store.ts`。

- [ ] 写 `posixAndCaseDistinct`、`twoSelectionsIndependent`、`staleLeaseRejected`、`staleTabCopyOnly`、`recoverOperationAfterReload`、`commitReplyLost`、`previewCannotWrite`、`freezeRevisionChanged`、`oldSocketAfterSwitchDenied`、`replayAfterTakeover`、`takeoverRace`、`cannotLeaveWorkspace`。覆盖 0 字节、超限、类型不符、压缩展开、链接越界、中文空格、切换后旧通知。对照旧选择槽会覆盖首个授权，旧监听在 zxHost 下不绑定。
- [ ] 实现[文件和会话协议](#文件和会话协议)。先用测试专用独立加密卷和事务元数据存放合成样本，重建引擎后保留。上传、打开、新建、另存、指定版本下载及删除均按主体和授权操作。先交付三端共用的文档 ID、受限路径解析和保存协议。T06 接 Excel 实际保存，T08 接 Word、PPT。禁止直接传路径。
- [ ] 在 Linux 恢复受控浏览器选择，统一预加载与主进程嵌入合同，不恢复任意目录选择及通用 Web API。切换时解除旧监听，再绑定新文件。接管先保护上一稿。单次选择授权按操作分开，写租约按员工和编辑器种类管理。
- [ ] 实现不可变快照、版本比较、操作回执、恢复点与待同步记录。用存储故障和断网注入验证同号重试只返回原版，冲突不覆盖。密钥或存储不可用时禁止明文落盘和虚假成功。
- [ ] S 运行 `node --test test/office-versions.test.ts test/office-contract.test.ts`，O 运行 `node --test tests/office-contract.test.mjs tests/web-files.test.mjs tests/catalog.test.mjs tests/conversation-history.test.mjs tests/word-delivery.test.mjs tests/history.test.mjs`。用合成快照和受控实例补查已确认版本在运行实例重建后仍能下载，回执和下载摘要一致。
- [ ] 分仓提交，记录对象、元数据、恢复点与失败重试边界。任何一条链路仍把任意宿主路径当作权限时，不进行下一阶段。

#### T06　Excel 远程端到端及隔离决策　R01–R07

**文件**　O 新增 `scripts/linux-web-check.mjs`、`tests/linux-web-check.test.mjs`、`tests/web-sheets.test.mjs`。调整 `src/sheets-editor.ts`、`src/sheet-save.ts` 和 `scripts/sheets.mjs`，更新 T01 的验收记录。

- [ ] 建立 `crossSheetRoundTrip`。合成工作簿含“明细”和“汇总”，明细 A1、A2 为 10 和 20，汇总 B2 写入公式 `=SUM(明细!A1:A2)`，带筛选及引用该区间的图表。A2 改为 35 后结果 45，撤销后 30，重做后 45。另建仅大小写不同的文件和第二员工的同名文件。
- [ ] 按合并稿“验收工具的执行条件和结果”创建真实浏览器验收工具，使用现有本地浏览器及项目工具，分别记录合成账号、操作耗时、版本回执、文件摘要和异常场景。预检缺依赖就明确报告，禁止把自动化点击记为员工操作或直接改写下载文件。
- [ ] 运行 O 的 `node --test tests/linux-web-check.test.mjs tests/web-sheets.test.mjs tests/sheet-save.test.mjs tests/sheet-authority.test.mjs`，在隔离环境执行新增 `node scripts/linux-web-check.mjs --suite excel` 和 `node scripts/linux-web-check.mjs --suite isolation`。实际执行上传、复制粘贴、计算、下载、重新登录、重建后回访，再用 Microsoft Excel 核对公式和图表系列。
- [ ] 同一人 A、B 标签分别打开不同 XLSX，B 先只读。复验 `staleTabCopyOnly`。A 有未确认改动时拒绝自动接管，取消后 A 仍可写。分别测试拒绝、保存后同意、保留恢复点、失联过期、第三标签竞争和预留超时。接管后旧标签写入失败，刷新后查原回执、列恢复点、另存新稿可用。两人操作同名文件，互换请求、下载和历史入口均失败。Windows 使用同样本复测。
- [ ] 提交脱敏记录和工具。**Excel 验证**须覆盖真实打开和重算、重启取回、两人隔离、Windows 无新增回归、冷启动与峰值资源五项证据。未通过先修复根因，继续用合成样本验证。

### C　业务与数据完整性

#### T07　企业身份、持久化和运行管理　R02、R04–R06、R12

**文件**　S 新增 `src/office/identity.ts`、`src/office/storage.ts`、`src/office/migrations.ts`、`src/office/lifecycle.ts`、`test/office-lifecycle.test.ts`，接入 T04、T05 模块，更新 `docs/production-storage.zh.md`。O 修改 `src/history-protection.ts`、`src/history-main.ts`，新增 `tests/web-recovery.test.mjs`。

- [ ] T07a 先用合成身份、卷和编辑记录写 `disabledEmployeeDenied`、`oldKeyStillReadable`、`noPlaintextFallback`、`busyInstanceNotReclaimed`、`recoverOperationAfterReload` 和 `deleteCopiesKeepOriginal`。未配置正式身份、密钥或保留策略时，生产入口必须关闭。
- [ ] T07b 从企业认可的 Web 身份取得员工和部门，服务端映射工作区权限并接入撤权。禁止把桌面员工 Key、启动令牌或管理凭据当浏览器身份。把静态实例清单替换为受控分配器，按身份加锁去重、配额拒绝、健康检查、闲置回收与异常恢复。
- [ ] T07a 用隔离存储验证合同，T07b 将同一合同接入获准的加密内容存储与事务数据库。建立主体、版本、回执、租约、恢复点、同步与删除队列，登记迁移版本及恢复步骤。验证密钥轮换、拒绝明文降级、过期清理、保留例外、断电恢复与同一卷单写者。
- [ ] S 执行 `node --test test/office-lifecycle.test.ts test/office-versions.test.ts` 和 `npm test`，O 执行 `node --test tests/web-recovery.test.mjs tests/history.test.mjs`。复跑 B 的工具，追加撤权后断开、过期清除、容器重建和备份还原。核对原聊天材料、桌面档案与服务端编辑副本边界。T07a 先用模拟的编辑专属 AI 消息、历史、同步副本与恢复点验证删除后均不可读。恢复旧备份后重放删除清单，原始聊天附件与独立另存件不受影响。
- [ ] 分仓提交并分别登记 T07a 与 T07b。T07a 通过且 T08 通过可进入 T09 合成验证。T07b 还须取得正式对接证据和 T09 复测记录。T07b 未验收前不能接收真实业务文件。

#### T08　Word、PPT 与预览　R03、R04、R06、R08、R09、R11

**文件**　S 新增 `src/office/materials.ts`、`test/office-materials.test.ts`。O 调整 `src/preview.tsx`、`src/web-files.ts`、`src/attachment-preview.ts`、`src/editor.ts`、`src/slides-editor.ts`、`src/knowwork.ts`、`src/office-fonts.ts`、`src/attachment-render.ts`、`src/word-save.ts`、`src/slides-recovery.ts`、`scripts/linux-web-check.mjs`。新增 `tests/web-documents.test.mjs`。

- [ ] 加入 `materialCannotBecomeTarget`、`wordSelectionOnly`、`slideValidationFailureKeepsDraft`、`missingFontReported` 和 `previewFailureDoesNotBlockSave`。输入包含两页 Word、修订、只读材料、三页 PPT、文本 PDF、TXT、损坏文档及缺字体样本。
- [ ] 接入统一授权、保存、恢复和回访。PPT 手工保存与 AI 生成校验分开。字体、OfficeKit WASM 与打印分别验证。按现有界面系统保留正文、必要提示和取消路径。正式 AI 生成用例在 T09 验证。
- [ ] S 运行 `node --test test/office-materials.test.ts test/office-contract.test.ts`。O 运行 `node --test tests/web-documents.test.mjs tests/attachment-preview.test.mjs tests/office-fonts.test.mjs tests/word-review.test.mjs tests/slides-progress.test.mjs`。新增 `node scripts/linux-web-check.mjs --suite documents`。用实际 Word、PowerPoint 复核下载件，记录原件摘要、页序、分页、修订和可编辑性。记录宽窄窗口、深浅主题、侧栏切换和导出差异。
- [ ] Windows 运行 `node scripts/desktop-test.mjs`，按[现有运行验收](OFFICE-VERIFICATION.md)补三端专项。提交测试与记录，缺少原生 Office 复核的用例标记待验收。

#### T09　智询模型、会话与成果卡　R03、R05、R08–R10

**文件**　O 修改 `src/client.tsx`、`src/word-client.tsx`、`src/editor.ts`、`src/sheets-editor.ts`、`src/slides-editor.ts`、`src/model.ts`、`src/provider.ts`、`src/word-sessions.ts`、`src/word-delivery.ts`、`src/conversation-history.ts`、`scripts/linux-web-check.mjs`，新增 `tests/web-model-context.test.mjs`。S 新增 `src/office/assistant.ts`、`test/office-assistant.test.ts`，接入 T05 的同步队列与 T07 的清除清单和授权检查。

- [ ] 用内存模型流模拟暂停、迟到、取消、无权限和断线。验证 `rejectLateEditAtSamePosition`、`lateReplyCannotWriteNewDoc`、`otherUserNeverSeesSelection`、`staleAssistantCopyBlocked`。另一标签接管、切换目标或另存后原任务不能修改新稿。
- [ ] 先将历史、技能、模型与任务路由纳入两仓 v1 合同及允许列表。任务绑定主体、标签、文档、正式版本、编辑修订号、租约、选区及其摘要和模型。仅服务端使用模型凭据。保持 Word 会话选择、Excel/PPT 临时选择和默认值不变。成果卡区分原交付快照和工作副本，同步故障只重试未完成的动作。
- [ ] O 执行 `node --test tests/web-model-context.test.mjs tests/model.test.mjs tests/word-sessions.test.mjs tests/word-delivery.test.mjs` 和新增 `node scripts/linux-web-check.mjs --suite ai`。用获准的合成材料及真实模型分别做 Word 局部修订、Excel 选区改写、PPT 生成单页和手工继续。开发模型结果不计入企业内网验收。
- [ ] S 执行 `node --test test/office-assistant.test.ts test/office-lifecycle.test.ts`。用三端实际生成的合成业务记录复测停用、删除、队列重试和恢复旧备份，验证编辑专属内容不可读，原聊天附件和独立另存件不受影响。复检工作台搜索、切换账号、模型不可用与断网后手改，恢复网络并核对租约后保存。T07b 缺环境时记录待验收项。两仓按实际差异提交。

### D　生产准入与撤回

#### T10　容量、离线与故障演练　R01、R05、R06、R12

**文件**　S 新增 `scripts/office-capacity.ts`、`test/office-capacity.test.ts`、`docs/office-linux-operations.md`。O 新增 `scripts/verify-linux-release.mjs`，补 `scripts/linux-web-check.mjs` 与 T01 验收记录。

- [ ] 建立 `releaseMismatchDenied`、`refuseAboveCapacity`、`restartDuringCommit`、`recoveryAfterDiskFull`。覆盖不匹配的镜像摘要、错误 CPU、磁盘写满、共享内存不足、强停、升级中断、旧协议重连及错误密钥。
- [ ] 检查制品、离线依赖、签名、许可和导入顺序。Linux 与 Windows 包不得混发。在禁止公网的目标网段验证冷启动和首次编辑。审查日志及浏览器请求，排除凭据、正文、服务器路径和真实文件名。
- [ ] 在隔离压测环境，O 执行新增 `node scripts/verify-linux-release.mjs --offline`、`node scripts/linux-web-check.mjs --suite recovery`，S 执行 `node --test test/office-capacity.test.ts`、新增 `node scripts/office-capacity.ts --profile pilot`。工具默认拒绝非获准隔离环境。按[容量与发布](#容量与发布)的档位、时间、样本数和候选门槛测量，报告最先饱和的资源与最大合格并发。
- [ ] 演练撤回及回读。验证已保存数据、未同步记录和恢复点可按授权取回。旧版本不兼容时禁止回写。验证在途编辑期间回收会等待，故障后不会重复记账或创建版本。
- [ ] 提交运维手册及脱敏报告。容量不足则降低试点上限或另行评审资源，禁止取消隔离来凑并发。

#### T11　双环境验收与发布决策　R01–R12

**文件**　O 更新 `docs/architecture/OFFICE-ARCHITECTURE.md`、`docs/architecture/CONVERSATIONS.md`、`docs/architecture/SHEETS-AND-SLIDES.md`、`docs/verification/OFFICE-DUAL-RUNTIME.md` 及文档目录。S 同步 `README.md`、`docs/production-storage.zh.md` 和 T10 运维手册。按实际版本更新本机总体设计总览。

- [ ] 按 T01 同一流程核实改后候选确实包含本轮改动。O 运行 `npm.cmd test` 和匹配的 `node scripts/desktop-test.mjs`，S 运行 `npm test`。分别记录桌面、远程 Web、真实办公软件和模型证据，另附仅办公工作台独立运行结果。
- [ ] 核对 T07b、T09 联合复测、T10 目标并发及回退记录，对照 PRD 逐行签收。每项写明样本、账号代号、硬件与浏览器、入口、期望、实际、摘要、证据位置、未覆盖范围及负责人。Windows 必经步骤不得新增。任一严重错误、必测项缺证或企业数据策略缺失，结论为不具备生产准入条件。
- [ ] 两仓分别执行全局约束中的设计同步检查、变更复核、按范围备份与临时资源清理。交付制品匹配清单、试点容量、操作指南和回退演练。将“具备试点条件”“试点通过”“正式发布”分别登记。
- [ ] 单独取得试点授权后，按企业服务端、运行管理、镜像、插件、Web 入口逐层开放给获准测试组。先核对合成任务，再按数据许可进入真实任务。审查窗口内发现越权或假成功立即停入并保全在途文件。正式发布须另有授权，不能由本计划自动触发。

### 回归与故障处理

| 检查范围 | 通过条件 | 不通过时 |
|---|---|---|
| 员工操作 | Windows 同样本未退化，Web 三端能完成并取回真实格式的成果，时间、操作和返工有对照 | 回到产生差异的任务，保持既有 Windows 发布 |
| 平台与安全 | 主体身份可信，授权、数据保留、删除、密钥、日志、出站和隔离有实测 | 关闭真实数据入口，保留隔离合成测试 |
| 运维与发布 | 容量、告警、启动、回收、离线安装、升级、回退和首版退出均有演练记录 | 限制试点或不开放入口，不用未验证版本覆盖旧版 |

## 每次交接必须留下的结果

**执行端与命令**　本文 O、D、S 标识的是命令的工作目录。PowerShell 中从 `Set-Location -LiteralPath $officeRoot` 进入 O，`Set-Location -LiteralPath $desktopRepo` 进入 D，`Set-Location -LiteralPath $serverRepo` 进入 S。变量由文首只读检查设置。Linux 使用同一检出的相对仓库目录，执行 npm 而非 npm.cmd。新增检查脚本只在对应任务创建后运行。命令退出非零、关键用例被跳过、无样本或未连接目标环境，都不得登记为通过。

| 修改范围 | 至少执行的复验 | 必须留存的证据 |
|---|---|---|
| O 的共享逻辑或 Windows 分支 | O 的任务专项、`npm.cmd test`、与候选版本配套的 `node scripts/desktop-test.mjs`。涉及真实模型与桌面入口时按项目规则追加专项 | 安装包和插件版本、实际打开与取消、保存后重开、原件保护和历史回访。隔离候选缺失时报告缺口，不能拿发布包替代 |
| S 的协议、网关、存储或回收 | S 的任务专项、`npm test`。新接口必须覆盖默认关闭、身份拒绝、并发与退出清理。跨仓执行协议样本一致性检查 | 两仓版本配对、错误码、数据库状态、撤权和回退结果。脱敏后记录，禁止携带凭据 |
| Linux 运行与浏览器 | T03 以后检查 Linux 进程和资源。T06 起用真实远程浏览器跑 excel、isolation，后续追加 documents、ai、recovery | 浏览器与 Linux 主机分离，记录版本、步骤、文档摘要、断线及重启结果。从下载件独立检查内容，不能仅凭文件存在或助手答复 |
| 设计及交付 | 在 D、S 各受影响仓库按本轮文件执行 `node scripts/check-design-sync.ts --staged`。交付前以各仓本轮首个提交的父提交作 `--base` 实参。记录前置改动与本轮改动的区别 | 设计对应关系、差异检查结果、未覆盖项、制品关联、备份与清理结果。没有本轮提交时如实标记未执行完整提交差异检查 |

**进度记录**　T01 在 O 的 `docs/verification/OFFICE-DUAL-RUNTIME.md` 建立验收索引。每项记录任务号、需求号、两仓基线与改动范围、失败用例和原因、修复后命令及结果、Windows 对照、Linux 证据路径、残余风险、下一步。详细日志、截图和合成文件只留本机，索引只保留脱敏摘要。使用“未开始、进行中、实现待验收、已验收、受阻”之一。发布另记，禁止只修改复选框代替证据。

**交接给下一位 Code Agent**　先读用户最新授权、工作区规则和本文件，再核实当前分支、工作树、验收索引及仍在运行的任务。以实际验证结果为准，从第一个未通过的已授权任务继续。若遇阻，报告具体缺少的输入、已尝试的办法、受影响的任务和仍能完成的部分。不要重做已通过的任务，不得自行切换版本、清理并行改动或扩大范围。

## 验收用例

### 员工怎样完成一次工作

员工从文档工作台选择文件，也可以从聊天成果卡继续。打开已有成果时能区分最初交付版和修改中的副本。同一员工在一个工作区内，Word、Excel、PPT 各允许一个可写窗口，其他材料只读。三个编辑器之间保留当前切换、未保存提醒和会话回访规则。员工不需要知道容器、挂载目录或引擎地址。

| 员工操作 | Windows 开发测试版保持现状 | Linux Web 生产版建议行为 |
|---|---|---|
| 打开与新建 | 系统对话框、本机最近文件、空白文档、现有模板 | 浏览器选取并上传副本、个人最近记录、空白文档、获准模板。上传前说明处理地点和保留期限 |
| 保存 | 按原逻辑写入本机目标，保留外部改动检查 | 保存到本人受控工作副本。服务端确认版本后显示“已保存”。原电脑上的文件保持原样 |
| 另存与取回 | 系统另存对话框，取消不丢稿 | “另存副本”创建新的工作文档。“下载副本”取回指定版本。浏览器开始下载只显示“已发起下载” |
| 关闭及返回 | 保持保存、放弃、取消与崩溃恢复 | 保存待确认时可重试或保留恢复稿。查看最后确认版本与恢复稿时间。过期后不保留仍可打开原文的虚假入口 |
| AI 协助 | 当前宿主身份、模型选择与任务授权边界不变 | 沿用智询身份和模型权限。只取授权文件和选区。模型中断后可继续手工编辑与下载 |

### 需求与可观察验收

P0 为相关阶段必须通过的条件。P1 可在技术验证之后补齐，纳入生产范围的 P1 在正式发布前也须通过。所有 Windows 已有行为的保护均为 P0。

**比对方法**　按同一合成样本分别记录改前 Windows、改后 Windows 和远程 Linux Web。每条功能通路至少重复 3 次，性能另按容量章节采样。记录点击、重复输入、重新选文件、人工修复次数和异常恢复路径。原件与同一已提交版本的多次下载核对 SHA-256。重新保存可能改变文件内部字节，跨版本对照正文、公式、修订、页序及可编辑性。关键样本须全部通过，不能依赖人工修复文件。T06 仅签收 R01–R07 中与 Excel 和合成环境相关的子项。T11 用完整三端和企业证据逐项签收。

| 编号 | 场景与期望 | 禁止行为与恢复 | 通过条件 |
|---|---|---|---|
| R01 · P0 | 现有员工在 Windows 升级后继续原工作 | 禁止自动上传旧文件、迁移本机数据库或依赖 Linux 服务。Web 不可用时仍能离线手改 | 同样样本在改造前后完成三端打开、保存、取消、回访和恢复。旧档案可读，原有权限及模型默认值不变 |
| R02 · P0 | 员工登录智询 Web，独立进入文档工作台 | 禁止再登录插件、暴露引擎口令或要求安装其他工作台。过期先重新认证，再核对文档归属 | 无其他工作台时仍可进入。远程 HTTPS 页面和 WSS 成功，未登录、停用、非本人资源均拒绝 |
| R03 · P0 | 新建或上传 DOCX、XLSX、PPTX，或从成果卡打开 | 不暴露服务器目录。空文件、伪造格式、损坏、超限或取消上传时保留正在编辑的文件 | 上传前后原件摘要一致。中文、空格、同名、仅大小写不同的文件各自可重开。交付快照与工作副本可分别取回 |
| R04 · P0 | 保存、另存、下载并在本机 Office 打开 | 未确认不能报成功。超时可查回执，重复保存不多写一版，冲突保留双方，磁盘满可清理后重试 | 每次成功得到唯一文档与版本标识。重启后下载同一版本摘要相同，另存产生新标识，取消下载不影响服务器版本 |
| R05 · P0 | 同一人双标签、两名员工同名文件、同一浏览器换账号 | 禁止授权相互覆盖、串会话、串模型或读他人数据。第二个同类标签先预览，可申请接管。原窗口未保存时先处理改动，禁止强制覆盖 | A、B 的列表、搜索、下载、日志、AI 上下文相互隔离。退出后旧链接及已打开连接失效。同一文档过期写入被拒 |
| R06 · P0 | 断网、刷新、强停、空闲回收、重新登录 | 不把本地未提交输入当成已保存。可恢复内容保留副本，不能保证找回的内容显示最后确认时间 | 已确认版本零丢失。故障后能区分最后保存、恢复稿与未确认操作。正常回收不丢未完成写入，重试不覆盖新版本 |
| R07 · P0 | 财务员工编辑带跨表公式、筛选和图表的 XLSX | 不以静态预览代替可编辑工作簿。计算失败保留原输入和上一版 | 修改源单元格后重算、复制粘贴、撤销、重做、保存回访。Excel 打开后公式仍为公式、结果正确、图表系列一致 |
| R08 · P0 | 员工在 Word 依据只读材料写作、校对和审阅 | 修改不得越过授权选区。拒绝建议或模型中断后保留手工修改 | 核对模板、分页、修订作者、接受与拒绝、引用材料摘要、历史回访。Word 打开下载稿继续编辑 |
| R09 · P0 | 员工生成和编辑 PPTX，检查演示效果 | 结构校验或字体异常不得静默替换已确认版本。失败可回到可编辑稿 | 手工与 AI 两条路径分别验证。PowerPoint 打开无修复提示，文本框可编辑、页序和备注正确 |
| R10 · P0 | 三端使用智询模型，选择失效或任务取消 | 禁止插件改宿主默认模型、把密钥发到浏览器或把迟到结果写到另一文档 | Word 会话级、Excel/PPT 临时选择分别生效。停用权限后拒绝新调用。断流后可手改、保存，旧结果不覆盖新稿 |
| R11 · P1 | 侧栏核对 Office、文本型 PDF 和 TXT，打印或导出 | 不支持的格式明确提示。预览故障不阻断编辑，缺字体给出可操作提示 | 多文件切换、缩放、深浅主题、常见宽度及异常恢复通过。核对中文换行、页数、表格、图表和导出内容 |
| R12 · P0 | 管理员在无公网环境部署、升级、撤回或停止使用 | 不依赖公网下载，不静默降级密钥保护。容量满时不抢占正在保存的用户 | 断网冷启动、拒绝不匹配版本、回退重开、配额、撤权、到期清理和恢复演练有证据。Windows 独立可用 |

## 代码复用边界

- **唯一编辑器基线**　GenOffice 社区 Web PR [#2283](https://github.com/genspark-ai/genoffice/pull/2283) 的 `2a1735d` 加五份补丁，对应 [智询锁定的 c5fe480](../../scripts/engine.mjs#L33)。逐份稳定 patch-id 已匹配。已有[官方快照 fa5b3a0 的模块](../../scripts/upstream.mjs#L5)与 KnowWork 校验脚本作为冻结输入，登记来源与摘要。Linux 构建不再叠一次补丁。
- **唯一业务实现**　Word、Excel、PPT 继续共用同一套智询改造。引擎入口、文件选择、进程、加密与通信随发布目标装配。禁止维护两份编辑器源码，禁止定期合并两套产品的功能。官方新功能先登记缺口，逐项验证后进共同基线。
- **借鉴范围**　对照 KnowWork v0.1.8 的 `deploy/docker/office.Dockerfile`、`office/entrypoint.sh`、`server/src/knowwork_server/office/containers.py` 和 `documents/editing.py`，采用非特权容器、虚拟显示、按人回收和版本回写思路。智询继续提供认证、会话、模型、工具和工作台。无需安装 KnowWork 服务、数据库、前端、MCP 门卫或其他工作台。
- **升级和许可**　维护一份来源清单，记录基点、补丁顺序、变换断言、官方摘取模块、原生程序、依赖锁和许可证。任一替换点匹配次数不等于 1 就停止构建。每次仅升级一类输入，同跑两端回归。核对 Apache-2.0 的 NOTICE、企业目录 ee 例外、商标、字体和模板授权。缺来源、缺许可或存在开发机绝对路径时阻止分发。

相关文档　[最初的 Linux 适配检查](LINUX-WEB-PORTING.md) · [产品需求](../architecture/OFFICE-DUAL-RUNTIME-PRD.md) · [技术方案](../architecture/OFFICE-DUAL-RUNTIME.md) · [实施计划](../superpowers/plans/2026-12-22-office-dual-runtime.md)
