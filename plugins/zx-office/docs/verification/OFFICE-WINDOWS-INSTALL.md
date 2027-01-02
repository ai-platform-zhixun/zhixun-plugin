# 智询文档工作台 Web 版 Windows 安装维护手册

适用于 Windows x64、智询 Web RC2 宿主和 zx-office 单包安装器 v1。面向运维和集团管理员。员工请看[网页版员工手册](OFFICE-WEB-USER.md)。员工使用浏览器，无需在员工电脑安装 Electron。本文描述开发验收环境，正式生产发布另行确认。

## 1. 先确定需要做哪一步

| 现场 | 操作 | 是否重启 |
| --- | --- | --- |
| 首次接入 | 运维安装一个 ZIP，配置两个服务，管理员启用并分配 | 首次启动 Java、Node |
| 增加未登记的新版本 | 同一根目录追加一个 ZIP，检查清单，协调两端重新加载，管理员选择升级 | 是 |
| 已登记版本间升级或回退 | 员工保存退出，管理员在同一工作台切换 | 否 |
| 修复损坏或迁移路径 | 用可信原包在新根目录重建完整版本集合，校验并切换两个服务的配置 | 是 |
| 临时停用 | 保存退出后，管理员撤销分配，保留版本、员工数据和审计 | 否 |

运维负责文件和服务。管理员负责集团内的工作台版本及可用员工。把 ZIP 放进文件区或浏览器并不会安装程序。备用版本和当前版各是一份完整 ZIP，升级无须再找配套引擎。

## 2. 安装前检查

- 已有兼容的智询 Web 主站、Chat Java、Node 运行宿主、数据库、文件区对象存储。主站内核为 DSH 0.3.0-rc.2，Java 支持 `OfficeReleases` 和 `OfficeInstallationService`，Node 支持 `officeRuntime` 的多版本清单。缺少任一端时先部署配套智询宿主。ZIP 只提供文档工作台。
- 本机工具为 Windows x64、PowerShell 7、Node.js 24 x64、系统 tar。安装机无需 npm 安装依赖、编译 Vite、Rust 或单装 Electron。依赖检查用以下命令，应显示 win32、x64、24.x 和 tar 版本。

```powershell
node -p "process.platform + ' ' + process.arch + ' ' + process.versions.node"
tar.exe --version
Get-PSDrive -Name D
```

- 本次每个 ZIP 约 201 MB，安装一个版本约 535 MB。建议预留 3 GB 空间容纳两个版本、解包暂存和备份，员工文件另计。使用本机短路径，避开网络盘、目录联接、同步盘和站点静态根目录。
- 示例使用 `D:\ZX\Inbox` 收件，`D:\ZX\Kits` 解包，`D:\ZX\Office` 只放程序和版本清单。真实路径可调整。根目录须专用，首次安装允许不存在或为空。部署账号有写权限，服务账号只需读取程序、执行引擎和读取清单。运行宿主的 `data` 指向独立可写的私有目录。限制其他用户读取证书私钥、服务密钥和员工数据。
- 先确认管理员具备本集团 `admin:plugin` 和 `admin:workbench` 权限。安排维护窗口，通知所有使用该实例的员工保存、关闭编辑器。核对活动访问数为零。新增版本前备份现有清单、两个宿主配置及可回退的完整安装包。不要靠强杀 Electron 清除占用。
- 离线包尚未签名。只使用可信渠道交付的 ZIP，向发布方独立核对 SHA-256。包内摘要和同目录校验文件只能帮助发现损坏，不能证明来源。

## 3. 从完整 ZIP 登记一个版本

以下在同一 PowerShell 窗口执行。首次安装可直接使用 0.30.38。要复现升级回退，先装 0.30.37，再按第 6 节添加 0.30.38。将对应 ZIP 放到收件目录，保留原文件名。输入提示时粘贴已独立核实的 64 位十六进制摘要。

```powershell
$ErrorActionPreference = 'Stop'
$OfficeRoot = 'D:\ZX\Office'
$Version = '0.30.38'
$Inbox = 'D:\ZX\Inbox'
$Kit = Join-Path 'D:\ZX\Kits' $Version
$Archive = Join-Path $Inbox "zx-office-$Version-web-windows-x64.zip"
$Expected = (Read-Host '输入可信发行记录中的 SHA-256').Trim()
if ($Expected -notmatch '^[a-fA-F0-9]{64}$' -or (Get-FileHash -Algorithm SHA256 -LiteralPath $Archive).Hash -ne $Expected) {
    throw '摘要错误，停止安装'
}
if (Test-Path -LiteralPath $Kit) { throw '请使用新的空解包位置，禁止合并旧文件' }
Expand-Archive -LiteralPath $Archive -DestinationPath $Kit
$Tool = Join-Path $Kit 'office.mjs'
node $Tool install $OfficeRoot
if ($LASTEXITCODE -ne 0) { throw '登记失败，先查看第 8 节' }
node $Tool verify $OfficeRoot
if ($LASTEXITCODE -ne 0) { throw '校验失败，禁止启用' }
Get-Content -Raw -LiteralPath (Join-Path $OfficeRoot 'releases.json') |
    ConvertFrom-Json | Select-Object version,bundle,publication
```

成功时输出可用版本和清单绝对路径。命令退出码为 0。保持 `$Kit` 及其文件不变可重复执行最后两条 node 命令。同一内容会报告无需变更。同一版本不同内容必须使用新版本号重新制作。工具最多登记 16 个版本。

```text
D:\ZX\Office\
    .zx-office
    releases.json
    0.30.38\
        installed.json
        pub\
            manifest.json
            objects\
        runtime\
            build-manifest.json
            package\lib\client.js
            package\lib\index.js
            server.cjs
            launch.mjs
            electron\
            engine\
            skills\
            zx-office-0.30.38-web.tgz
```

安装器核对外层引擎、内嵌 Web 包、静态清单及对象、插件身份、平台、协议和表格程序，生成安装内容摘要。先暂存，逐项复核后原子替换 `releases.json`。登记行为不会创建集团授权，不会自动改变员工使用的版本。不要编辑目录内文件、手改版本号或移动单个子目录。

## 4. 首次配置与启动

| 配置归属 | 应设置的值或检查方法 |
| --- | --- |
| Chat Java | `dce.plugins.shared-store=true`、`dce.plugin-static.enabled=true`、`dce.office.releases=D:/ZX/Office/releases.json`。已有文件区、对象存储、工作台和权限表须完成配套迁移，包含 `037_file_area.sql`。不得在已有库重复执行建表脚本。 |
| Node 运行宿主 | 现有配置中的 `releases` 指向同一份 `D:/ZX/Office/releases.json`，替换旧的单版本 `bundle`。清单中的路径是绝对路径。 |
| 私有凭据 | Java 的 `dce.office.host-key` 与运行宿主的 `secret` 使用同一份至少 32 字节的随机密钥。沿用受控的服务密钥管理。禁止写进安装包或前端。 |
| 站点连接 | 保留已验证的 `site`、`parent`、`java`、`hostname`、`firstPort`、`slots`、`tlsKey`、`tlsCert` 和 `data`。本机主站为 HTTPS，Java 为回环 HTTP，编辑器使用独立域名。证书覆盖两者，编辑器端口段可用，私有目录不能作为 Web 静态目录。 |

1. 先确认数据库和对象存储可用。按现场已有的启动方式启动 Java，确认员工和管理员可登录。
2. 启动 Node 运行宿主及主站。本机配套入口为运行宿主工程的 `scripts/serve-office-web.mjs`。已有服务管理器时由它启动，避免同一端口重复运行。
3. 检查两端日志没有目录、TLS、版本或摘要错误。打开主站，以集团管理员登录。两个服务均在进程启动时读取清单，新增目录后仅刷新浏览器无效。
4. 需要手工启动现有本机 Node 网关时，在运行宿主目录执行以下命令，选择已完成上述设置的私有配置文件。该命令仅供运维在专用终端使用。

```powershell
$Config = (Resolve-Path -LiteralPath (Read-Host '输入运行宿主配置文件绝对路径')).Path
node scripts/serve-office-web.mjs $Config
```

## 5. 集团安装、分配与员工验证

1. 管理员从「设置 → 账号 → 管理文档工作台」进入，刷新状态。核对集团与版本。首次选择「安装 0.30.38」或对应版本，确认后检查当前版本。此时员工仍未获分配。
2. 选择员工单位，检索测试员工并勾选，点「保存分配」再确认。只分配给试用员工。已有组织范围配置沿用原管理入口，不要覆盖其他分配。
3. 员工以本人账号登录，从「工作台 → 文档工作台」进入，使用本人文件区里的合成样本。插件不会要求另登账号。未分配员工应不可见且不能直达。
4. Word 追加一句文字，Excel 修改一个数值并保留相邻公式，PPT 修改演讲者备注。逐个点保存，看到「已保存」后关闭并重开。核对修改、文件 ID、文件版本和原稿。检查保存时是否新增文件版本。
5. 需要确认实际引擎来自哪个版本时，在仅运行本次测试实例的机器上，编辑期间执行以下只读命令。按路径区分其他 Electron 应用，不能按进程名批量结束。

```powershell
Get-Process -Name electron -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and $_.Path.StartsWith($OfficeRoot + '\') } |
    Select-Object Id,Path
```

进程应位于当前版本的 `runtime\electron`。使用前未看到 Electron 属于按需启动的正常情况。

## 6. 升级

**先登记，再切换。** 先在管理页记下集团、当前版本、工作台 ID、分配范围和在用人数。保留旧 ZIP 及可信 SHA-256。选三份合成样本作为基准，记下最新文件版本和内容。

1. 待员工保存退出，确认没有活动访问。若目标已在管理员页面的版本列表中，直接到第 4 步。
2. 需要增加新版本时，按维护窗口暂停接入，正常停运行宿主和 Java。数据库及对象存储无需因安装器而重建。使用新 ZIP 重复第 3 节，`$OfficeRoot` 保持不变。看到两个版本才继续。
3. 按第 4 节重启两个服务。在管理页点「刷新状态」，核对旧版仍为当前版本、新版可选。此时可先用旧版重开基准文件，确认没有提前切换。关闭窗口并等活动数归零。
4. 点击「升级 0.30.38」和确认，刷新，核对版本、工作台 ID 和人员范围。若另一个管理员已改过配置，先重新读取状态再决定，禁止绕过版本检查。
5. 重新登录员工端。检查进程实际路径，读回旧版本保存的三份样本，再分别编辑、保存、重开。更新安装维护记录。旧版本文件、清单条目和授权数据全部保留。

已登记版本可在管理页面切换，不必停止 Java 和 Node。新增可选版本仍需要协调两端加载同一份新清单。

## 7. 回退、恢复和停用

**常规回退**。员工保存并退出，管理员刷新状态，选择「回退 0.30.37」并确认。旧版应显示新版最后保存的内容。检查文件版本没有因回退而降低，工作台 ID 与分配不变。用合成样本再写一次，重开确认。需要恢复新版时再次选择「升级 0.30.38」。如果某文件无法正确读取，先保护原件与版本记录，暂停编辑，切回可读取的版本，禁止保存覆盖。

**未切换时登记失败**。对旧根目录运行 `verify`。旧清单和目录完整可沿用原配置恢复服务。安装过程中停电、磁盘满或意外退出时先按第 8 节排查。不要把未登记目录直接写入 JSON。

**重建或迁移**。若整份程序损坏，或需迁移路径，在另一空根目录按第 3 节逐个重装当前版与备用版的原始可信 ZIP。必须使用与原归档相同的字节，核对旧清单里的 `version`、`archive`、`manifestSha256`。根目录变化时清单含绝对路径，禁止直接搬走清单。停服后同步更改两端配置指向新清单，保持原数据库、对象存储、宿主密钥和员工私有目录。确认可读写和回退后才可退役旧目录。

**停用和退役**。在管理页移除员工并确认撤销分配。若使用组织授权，同时检查组织范围。测试普通员工不能重新进入。停用不删除文件。安装器不提供自动卸载或删版本命令。需要缩减版本时，先确认所有集团没有引用待移除版本，再按重建流程准备较小的版本集。保留当前版和至少一个可用回退版，勿直接删除活动目录。

**备份边界**。安装 ZIP 只含程序。员工文件的恢复依赖数据库中的文件版本及对象存储内容，恢复稿和运行数据位于独立私有目录。按组织策略对这些数据做一致性备份，密钥单独保管。回退插件不等于恢复数据库或文件，不承诺恢复未持久化的输入。灾备还原和异机迁移需在独立环境演练。

## 8. 常见异常和处置

| 现象 | 先检查 | 处置 |
| --- | --- | --- |
| ZIP 摘要不符、引擎损坏或版本不匹配 | 发行记录、平台、版本、文件传输 | 停止执行。取回可信原包，在全新解包目录重试。不要拼装不同批次的文件。 |
| 非空目录或同版本内容不同 | 安装根与解包目录是否混用，是否重复使用版本号 | 保留原目录，选择新根目录或取得有新版本号的安装包。 |
| 安装锁已存在 | 读取 `.install.lock` 的 PID，用 `Get-Process -Id` 和进程启动时间确认，检查其他部署任务 | 运行中请等待。确认进程已退出且无其他安装任务后，备份清单，仅移走该遗留锁。 |
| 异常中断后版本目录异常 | 比较 `releases.json`、上次正确清单、已登记目录和版本数，查看 `.stage-` 前缀的暂存、临时清单及孤立目录 | 停止并行操作，保留现场。已有清单完整时仅隔离可确认未登记的中断产物，再验证。无法确认时按第 7 节重建，禁止覆盖旧版。 |
| 管理入口不可见或列表为空 | 集团和管理员权限，两端实际读取路径，开关和 Java 启动日志 | 检查授权、版本目录及服务读取权限，新增版本后同步重启。普通员工不应看到管理按钮。 |
| 切换被拒绝 | 有无活动访问、工作台修订是否已变化、版本是否已登记 | 正常保存退出，刷新状态。断线时等待访问释放或过期。不要强行杀进程、修改数据库或跳过权限。 |
| 登录成功但打不开插件 | 检查两端是否同一清单、密钥一致性、端口、DNS、TLS、目录执行权限和引擎依赖 | 查主站、Java 和 Node 日志，确认员工被分配。运行 `verify`。检查安全软件隔离记录，禁止关闭安全校验。 |
| 文件区空白或无法保存 | 员工身份、文件版本、文件区迁移、对象存储、磁盘容量 | 保留编辑窗口，核对保存结果与版本，必要时另存，避免未经核对反复覆盖。 |
| `verify` 报内容变化 | 保存安装记录和异常日志，确认是否误将员工数据目录放进程序目录 | 停止使用受影响的目录，按可信 ZIP 重建。不得修改摘要伪造通过。 |

日志对外提供前去除 Cookie、令牌、访问票据、模型凭据、员工标识和文件内容。维护记录至少包含时间、执行人、ZIP 摘要、旧新版本、工作台 ID、分配范围、重启情况、文件回读结果和回退结果。

## 9. 制作机复现

仅适用于已经具备离线构建输入的发布机。安装现场不需要执行此节。使用本次通过验收的配套 Web 和运行宿主版本。在 `zhixun-plugin\plugins\zx-office` 运行以下命令。每次正式构建分配独立版本号，禁止以重打包结果覆盖已经交付的同号归档。

```powershell
$ErrorActionPreference = 'Stop'
$Web = (Resolve-Path -LiteralPath '..\..\..\zhixun-web\zhixun').Path
$HostRoot = (Resolve-Path -LiteralPath '..\..\..\zhixun-backend\dsh-runtime-host').Path
$Version = (Get-Content -Raw -LiteralPath package.json | ConvertFrom-Json).version
$Report = Join-Path $PWD "release\zx-office-$Version-comparison.json"
$Output = Join-Path $PWD 'release\windows-office'
npm.cmd run pack:all
if ($LASTEXITCODE -ne 0) { throw '构建失败' }
npm.cmd run verify:web
if ($LASTEXITCODE -ne 0) { throw 'Web 验收失败' }
node deploy/bundle-windows.mjs $Report $Web $HostRoot $Output
if ($LASTEXITCODE -ne 0) { throw '发行包制作失败' }
Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Output "zx-office-$Version-web-windows-x64.zip")
```

打包器利用现有 `publish-office.mjs` 生成静态资源，附带现有 `office-releases.mjs`、`install-web.mjs` 和安装 CLI。Windows 引擎已含匹配的 Web 包。每个 ZIP 都要单独记录完整 SHA-256，与配套宿主版本和手册一起交付。每轮至少完成第 5 至 7 节的回归，不能只检查 ZIP 是否存在。

## 10. 0.30.35 至 0.30.37 安装验收记录

2027-01-02 · P07 K213 H096。配套备份分支 backup/office-windows-kit-20270102，插件工具与桌面台账分仓维护，沿用 Java 和运行宿主 edbe3515、主站 fab95ffb 的配套基线。Windows 本机正式 Web 主站构建、单逻辑核 Chrome 159、隔离 Spring 测试启动器、H2 Oracle 兼容模式与 WSL MinIO。未修改宿主源码。

- 空库安装 0.30.35，未分配时拒绝直达，指定员工可编辑三类文件。重复安装不改变清单，混版静态资源和损坏引擎均被拦截。
- 新增 0.30.37 后重启仍使用旧版。管理员升级、回退、再次升级，工作台编号和分配不变。三次切换前后核对了员工访问和实际引擎目录。编辑会话未关闭时切换请求被拒绝。
- Word 从初稿连续保存至第 5 版。Excel 数值从 9 改为 27，再改到 42，保留公式 =A1*3。PPT 在备注保留两轮增补。回退和重启均读到已保存结果。撤权与重新分配通过，普通员工不能管理。
- 本次验证单包维护链路，未验证生产数据库、Linux 整机、迁机恢复、断电恢复、长时间连续办公或正式发布。完整 ZIP 的摘要、日志和测试数据仅保存在本机。

## 11. 0.30.38 现场维护要点

2027-01-02 · P07 K213 K215 H096 · 配套分支 `backup/office-web-daily-03038-20270102`。沿用第 10 节宿主基线。候选包 `zx-office-0.30.38-web-windows-x64.zip`，本机副本 SHA-256 为 `c2d34b9c19fe7246b10073b253e5a27f925c873a696dc93615c9c80d881fbb9b`。重新构建后请重新登记摘要。

1. 安装前确认 Java 和 Node 引用同一份 `releases.json`。安装后先运行 `verify`，再启动服务。原集团仍为 0.30.37 属于预期。管理员在「管理文档工作台」升级，员工重新打开工作台。主页应显示「智询文件区」「刷新文件区」「上传文件」。未显示时先查集团当前版本、缓存和文件区能力注入。
2. 如果报 31103，先看可用版本和活动访问数。退出工作台和账号，刷新管理页。浏览器异常退出后仍可能保留有效访问，重启 Java 也可能保留。等待释放或授权过期，不要改数据库或强制切换。旧诊断库有四个有效访问时已实测拦截。
3. 核对文件区中同名文件的短编号和版本。收藏按文件 ID 识别，原按名称保存的收藏可能需要重新设置。保存失败时保留编辑页面与恢复稿，先核对版本。避免删除运行宿主数据目录。
4. Excel 网格可能先于公式就绪。保存期间会短暂锁定编辑区。单核 Chrome 下，改动一个被一万行公式引用的值，连续八次点击保存到显示「已保存」用了 5.08 至 6.32 秒。切换工作簿的另一轮曾用 8.93 秒。该样本用于复验数据一致性，不代表所有机器的响应上限。
5. 若要验收 AI，另行给合成测试账号分配可用模型，等待模型名称和历史会话就绪再发一条只读提问。确认得到新回复后再改正文并保存。检查会话启动和模型代理的返回，目录可见与生成成功须分开验证。模型服务不可用时仍可手工编辑。
6. 交接时按[员工手册](OFFICE-WEB-USER.md)用合成稿复验。保留 0.30.37 作应急回退。旧版复现过大表保存后立即连续输入产生错误值，回退后暂停此类操作，先核对已保存内容。程序回退不会把文件内容回退。

Windows 本机从空库启用 0.30.38，另在已安装环境由管理员执行 0.30.37 → 0.30.38 → 0.30.37 → 0.30.38，工作台标识和分配范围保持不变。Word 第 6 版在回退及再次升级后摘要相同，旧 Excel、PPT 可重开。仅用于开发验收。生产环境、真实信创终端、单用户一小时连续办公仍需单独验证。
