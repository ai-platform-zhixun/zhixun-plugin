# 文档工作台双环境实施与验收索引

[0.30.0 公共源码、双包构建和单用户 Web 验收边界](../architecture/SHARED-PACKAGES.md) · 本轮状态优先于下文早期路径和分阶段记录。

2026-12-22 起。本索引对应 [R1 实施计划](LINUX-WEB-REVIEW-R1.md)，是 Windows 桌面与 Linux Web 双环境改造的进度、证据与交接入口。正式生产部署、真实企业数据接入和正式发布仍需单独授权。

## 当前状态

- 状态词：`未开始`、`进行中`、`实现待验收`、`已验收`、`受阻`。只有实测证据能支持“已验收”。
- 当前阶段：A（保护 Windows 基线）收尾、B 阶段进行中。T01 核心改前对照通过、实现待验收（剩余矩阵受 `pwsh`/模型环境限制）；T02 的 Windows 候选 `0.29.54` 构建与桌面回归通过，状态已验收；T03 的 Linux 输入已安装，三端页面、DOCX/XLSX 编辑保存与 `startLinuxOffice` 已实测，进行中；T04 合同层、origin 守卫、S 网关/实例/代理/监听器/WSS、main 显式启用、Electron HTTPS iframe 与浏览器 WSS 已实测，进行中；T05 已开始内存文档/版本/操作回执与 gateway HTTP 资源。最新全量：O 324 pass/2 skip，S 99 pass。
- 工作区：D 为 `zhixun-desktop`，S 为 `zhixun-server`；基线见下表。D 工作树含其他并行任务的未提交改动，本索引只登记本轮触达文件。

### T01 开工基线

| 项 | 2026-12-22 实测 |
| --- | --- |
| D HEAD | `ef891f9be47c65c26165ff402bb5659a29d86c07` |
| D 工作树 | 有并行改动；含 `plugin-project/zx-office`、其他插件与桌面脚本。不得清理或整体暂存 |
| S HEAD / 工作树 | `fff53c98ddc6b8cddd6450154431f051b0a88dd0` / 干净 |
| GenOffice-KW | `c5fe4804f1f54c0a79defd3c9160983946ee7359`，等于上游 PR 基点和五份补丁后的固定点 |
| GenOffice 摘取源 | `fa5b3a04aaaa15781f5ec38645cbbb2f7bb7490f`，工作树干净 |
| KnowWork 参考 | `9a8cceff005c88200ad0ef8297cb158e8298e076` |
| 插件版本 | 工作树 `zx-office@0.29.53`；D 的 HEAD 内版本为 `0.29.57`，工作树把它改回 `0.29.53`。这是开工前已有状态，尚未确认是否为有意回退，T01 保留原样并记录 |
| 候选归档 | `release/zx-office-0.29.53.tgz`，41,993,204 字节，SHA-256 `ebc2d5a7b03c991645f383605f1af36b41f64ddd4fecc5f9d9aa043808381bd1` |
| 正式 pilot 清单 | `zx-office@0.21.8`，与工作树版本不同属预期；未修改正式清单 |
| 改前候选清单 | `apps/desktop/.desktop-build/zx-office-0.29.53/preview-plugins.json` 由 `scripts/candidate.mjs` 生成，31,009 字节，SHA-256 `c63314fd80a5fd512af996d26acdc9c6ab52362e5fc9be1f0ba58dc5f3e8b235`，`officeVersion=0.29.53` |
| 改前候选安装包 | `apps/desktop/.desktop-build/zx-office-0.29.53/unsigned-artifacts/DCE SUPER HARNESS.exe`，558,977,373 字节，SHA-256 `d3dfe93530111f863fc3936ebb51a1498ebfca30d5f5da9d355c27524f2fd726`。`packaging-runs/2026-12-22T06-22-16.362Z-qqClt8/result.json` 为 `success: true`（32 个阶段，13.79 分钟）；打包 smoke 已过 Office skills、转换与重算，未签名。当前 PowerShell 5.1 包装器在成功打包后返回 1，原因是它把 pnpm 的 stderr 作为错误；以这次 `result.json`、产物摘要和后续 `desktop-test` 的成功为准 |

输入证据原始 JSON 留在本地忽略目录 `.evidence/office-dual-runtime/T01/observed-inputs.json`，仓库内只保留摘要。检查器输出不含机器绝对路径。

## 任务总览

| 任务 | 需求 | 状态 | 本轮实际结果 |
| --- | --- | --- | --- |
| T01 建立可重跑桌面与来源对照 | R01、R12 | 实现待验收 | 检查器、可信清单、候选 0.29.53 与 Windows 桌面核心改前对照通过；剩余对照项见 T01 小节 |
| T02 显式运行模式与独立构建 | R01、R02 | 已验收 | 运行模式、独立目标、路径保护单测通过；`0.29.54` 候选构建与 Windows 桌面回归通过；未提交 Git（基线含既有未提交改动） |
| T03 Linux 引擎与私有实例 | R01、R02、R07、R12 | 进行中 | WSL 输入已装；`xlsx-sidecar` ELF 构建/327 Rust 测试、三端页面、DOCX 编辑回写、XLSX 编辑/重算/Ctrl+S/重开读回通过；`build-linux.mjs` 真实重建暂存/manifest；`startLinuxOffice` 在 WSL 启动真实引擎，自动 Xvfb、关闭后端口释放、缺依赖/中止/超时清理测试通过（Windows 314 pass/2 skip；WSL 6 pass）。独立 Linux JS 构建、容器隔离未完成 |
| T04 远程浏览器与员工隔离 | R02、R05 | 进行中（合同层+origin 守卫+S 网关/实例/代理/监听器/WSS+main 显式启用+配置+编辑器域监听器+O web-session/office-instance/Web 客户端/iframe 握手） | S/O Office v1 共享样本与解析器、O origin 守卫通过；S 全量 94、O 全量 324 pass/2 skip；WSL 真实联调 gateway→tabProof→编辑器域代理→Linux 引擎，docs/sheets/slides 均 200 HTML；WSS 首帧认证/重连/撤销关闭通过；main 显式启用+配置可创建会话；编辑器域监听器已接；Electron HTTPS iframe 握手/兑换/取真实 Linux 引擎 `/docs/` 200（780 字节，GenOffice Docs）；浏览器 WSS 首帧 ready；bob 跨账号 404；完整双员工隔离未做 |
| T05 浏览器文件与可重试保存 | R03–R06 | 进行中（内存文档/版本/回执+HTTP 资源+操作查询） | S `office/documents.ts` 与 gateway `/v1/office/documents`、`/commits`、版本列表/下载、`/operations/{id}` 与 `/operations` 已实现并通过 5 项测试（全量 S 99 pass）；文件存储、租约、上传/删除、UI 未做 |
| T06 Excel 远程端到端 | R01–R07 | 未开始 | 待 T05 |
| T07 企业身份、存储与运行管理 | R02、R04–R06、R12 | 未开始 | 待 T06 与 C 阶段授权 |
| T08 Word、PPT 与预览 | R03、R04、R06、R08、R09、R11 | 未开始 | 待 T06 与 C 阶段授权 |
| T09 模型、会话与成果卡 | R03、R05、R08–R10 | 未开始 | 待 T07a、T08 |
| T10 容量、离线与故障演练 | R01、R05、R06、R12 | 未开始 | 待 T09 |
| T11 双环境验收与发布决策 | R01–R12 | 未开始 | 待 T10；发布另行授权 |

## T01 · 可重跑桌面与来源对照

**状态：实现待验收（核心改前对照通过）**

### 已完成

- 先写 `tests/office-inputs.test.mjs` 并确认因 `scripts/check-office-inputs.mjs` 不存在而失败；实现后 6 项通过。
- 新增 `scripts/check-office-inputs.mjs`：只读收集并输出插件版本、D/S 基线、当前工作树差异摘要、KW 五份提交的稳定 patch-id、10 个 GenOffice 摘取模块 SHA-256、两份 Windows 原生程序（PE 架构）SHA-256、五份许可文件摘要、TGZ 摘要、候选清单/安装包状态与工具版本。
- `scripts/upstream.mjs` 导出 `upstreamModulePaths`，让摘取清单和检查器共用同一列表，避免两处漂移。
- `node scripts/check-office-inputs.mjs --save .evidence/office-dual-runtime/T01/observed-inputs.json`：检查器正常产出；退出码 2 仅因为候选清单和安装包当时缺失（`GAPS (2)`），不是输入不匹配。
- `node scripts/candidate.mjs`：退出 0，生成 `apps/desktop/.desktop-build/zx-office-0.29.53/preview-plugins.json`，`zx-office` 条目为 0.29.53，四个工作台插件版本配套。
- Windows 候选离线打包完成。`packaging-runs/2026-12-22T06-22-16.362Z-qqClt8/result.json` 为 `success: true`；安装包 `d3dfe935…4f2fd726` 与 `observed-inputs.json` 中记录一致，`--expect` 与可信清单 `MATCH`。打包后 `unsigned-artifacts/.zhixun-accepted.json` 记录了交付保留。
- 清掉宿主继承的 `ELECTRON_RUN_AS_NODE=1` 后，`npm.cmd test` 全量 **297 pass / 0 fail**。
- `node scripts/desktop-test.mjs --skip-key` 通过（同安装包 SHA-256）：两步欢迎/预览 Skip、空 Key 进入、抽屉与 Office 首页、合成 DOCX 打开、编辑、保存、新建、回首页、重开、安装包摘要不变、无非回环 HTTP(S) 请求。
- 修正了本轮基线中的旧测试假设与测试宿主：办公首页 logo 已改为打包的 data URL PNG（旧断言等 `/icon.png`；`native-test.mjs` 与 `home-test.mjs` 的宿主 esbuild 补 `.png: dataurl` loader）；“新建”后编辑器在下一个 250ms 状态轮询才清除旧路径，重开最近文件前先等待列表不再显示旧文档为“正在编辑”。另给 `scripts/dialog.ps1` 补 UTF-8 BOM，使 Windows PowerShell 5.1 能解析中文并在无真实 `pwsh` 的机器上通过临时 `pwsh` 兼容入口（`.evidence/office-dual-runtime/pwsh-shim/`，未入仓）。这些只改测试/测试宿主，未改产品行为。

### 命令与结果

| 命令 | 结果 |
| --- | --- |
| `node --test tests/office-inputs.test.mjs` | 6 pass / 0 fail；覆盖正确基线、错误引擎提交、错误 patch-id、错误摘取模块、错误 PE 架构、错误制品摘要、报告字段 |
| `node scripts/check-office-inputs.mjs`（观察时） | 退出 2；`engine.*`、`patches=5`、`upstreamModules=10`、`win32.native=2`（均 `x64`）、`artifact.*`、工具版本均输出；缺口为候选清单与安装包 |
| `node scripts/candidate.mjs` | 退出 0，创建集成预览候选清单 |
| `& .\scripts\package.ps1`（Windows PowerShell 5.1，UTF-8 默认读取） | 产物生成成功，`result.json success: true`；包装器进程退出 1 是 pnpm stderr 触发的 PowerShell 错误流，不作为打包失败证据。本机无 `pwsh` 命令 |
| `node --test tests/preview.test.mjs`（清除 `ELECTRON_RUN_AS_NODE`） | 2 pass；原全量测试的唯一失败是该环境变量使 Playwright 的 Electron 以 Node 模式启动，不是产品回归 |
| `npm.cmd test`（清除 `ELECTRON_RUN_AS_NODE`） | 297 pass / 0 fail（`npm-test.log` 初次 296/297 为同一环境变量） |
| `node scripts/desktop-test.mjs --skip-key` | 通过；最终重跑见 `desktop-test-final.log`。只能使用 `--skip-key` 的无 Key 预览路径：默认路径在欢迎页交互前 `connectOverCDP` 60 秒超时，后续需确认是否验证工具时序问题 |
| `node scripts/desktop-test.mjs --skip-key --single` | 受阻：`nativePicker` 调用系统文件对话框时 `spawn pwsh ENOENT`；本机没有 PowerShell 7。另存取消等需要该对话框的对照待环境补齐后运行 |
| `node scripts/desktop-test.mjs --skip-key --single`（临时 `pwsh` 兼容入口） | 通过，`desktop-test-single2.log`：单文档、无版本历史/标签，脏稿新建与打开取消、保存后回访重开 |
| `node scripts/desktop-test.mjs --skip-key --word-recovery`（同上） | 通过，`desktop-test-word-recovery.log`：最近恢复取消、系统选择器恢复后手动保存、明确放弃后原件未改、保存重开 |
| `node scripts/native-test.mjs --disk`（同上） | 通过，`native-test-disk.log`：外部改稿检测、保留当前修改、显式重载后磁盘字节保留 |

### 关键决策

- 可信基线的不可变字段：插件名/版本、D/S HEAD、KW/上游/补丁基点提交、五份补丁数组（SHA + 稳定 patch-id + 主题）、摘取模块（路径 + SHA + 大小）、Win32 原生程序（路径 + SHA + 大小 + PE 架构）、许可文件摘要、TGZ SHA/大小。共 13 个顶层钉死字段。
- 工作树差异摘要包含 `git status --porcelain`、`git diff --binary HEAD` 与未跟踪文件内容；它是证据，不应在 T02 实施后继续当作一致性断言。
- 检查器只输出仓库相对逻辑路径，不输出机器绝对路径。真实可信清单保存在本地忽略目录，由 `--expect <local-json>` 指定。
- 退出码：0 = 与可信清单一致且无缺口；1 = 不可变输入不匹配；2 = 有缺失输入（未证明通过）。

### 未完成与下一步

1. T01 已封存可信的候选、安装包摘要和“打开—编辑—保存—回访”核心对照，并补了单文档切换取消、恢复流程、外部改稿；仍待验收：只读、占用、成果卡、完整回访、AI 中断与 Windows 原生 Office 打开结果。本机无 `MIMO_API_KEY`，不能宣称完整 T01 已验收。
2. 默认（不带 `--skip-key`）`desktop-test` 在欢迎页交互前挂起 `connectOverCDP`；`--skip-key` 路径通过。记录为待查验证工具/启动时序风险，不当作产品通过或失败。
3. 可用 `--skip-key` 的受控预览作为后续 Windows 回归入口；需要完整原始验收矩阵时先补齐 PowerShell 7 与获准模型环境。T02 的构建/运行模式改动必须复跑本轮已通过的命令并核对候选摘要，任何新增差异回滚并修复。
4. `--expect` 已通过；`trusted-inputs.json` 与最终观察记录只保留在 `.evidence/office-dual-runtime/T01/`，不提交。下一次改动前继续核对 `observed-final.json`、`check-final.txt` 与 `check-expect-final.txt`。

## T02 · 显式运行模式与独立构建

**状态：已验收**

### 已实现

- 新增 `src/runtime-mode.ts`：`resolveOfficeMode(config, platform)` 只读取受信启动环境。Windows 未设置 `ZX_OFFICE_MODE` 时保持旧优先级（有 `DSH_OFFICE_ELECTRON` 为 `local-web-preview`，否则 `windows-desktop`）；显式模式只接受 `windows-desktop`、`local-web-preview`、`linux-web`，与平台或启动参数冲突时抛 `OfficeModeConfigError` 及错误码。
- `linux-web` 必须提供 `ZX_OFFICE_APP_ORIGIN`、`ZX_OFFICE_EDITOR_ORIGIN`、`ZX_OFFICE_USER_DIR`、`ZX_OFFICE_INTERNAL_URL`；两个来源必须是不同的精确 HTTPS origin（不含路径、凭据、通配符、尾斜杠），用户目录为绝对路径。
- `src/index.ts` 的 `apply` 启动时解析一次模式：配置错误只记日志并禁用办公入口，不抛穿宿主；`linux-web` 目前记录“运行入口尚未接入”并禁用，等 T03/T04。Windows 的 `OfficeService` 构造、环境与默认行为未改。
- 新增 `scripts/build-target.mjs`：`parseBuildTarget` 支持 `--target` / `ZX_OFFICE_BUILD_TARGET`（默认 `windows-x64`，冲突或未知目标拒绝）；`resolveBuildLayout` 校验目标与宿主平台/架构匹配；Windows 输出路径与原有 `runtime/native-brand-<version>`、`dist`、`release` 完全一致；Linux 暂存为 `runtime/linux-x64/<version>/{engine,dist,release}`，与 Windows 输出不重叠。
- `assertSafeBuildOutput` 在写入前拒绝非绝对路径、根目录、越界路径和任一层目录联接；`buildTargetManifest` 生成含插件版本、引擎提交、协议版本、目标平台与架构的候选清单对象。
- `scripts/engine.mjs` 与 `scripts/build.mjs` 已接入目标解析与布局；默认仍走原来的 Windows 路径。`--target linux-x64` 目前明确掷出“Linux 构建入口由 T03 实现”，不写入 Linux 产物；`dev-paths.mjs`、`local-only.mjs` 的共享转换尚未拆分，留给 T03/T04。

### 命令与结果

| 命令 | 结果 |
| --- | --- |
| `node --test tests/runtime-mode.test.mjs tests/local-only.test.mjs` | 6 pass / 0 fail（含 5 项运行模式/目标测试与 1 项 local-only）。覆盖 `desktopDefaultUnchanged`、`linuxRequiresExplicitConfig`、`linuxCannotOverwriteDesktop`、非法宿主/目标、越界与目录联接、候选清单字段 |
| `node scripts/build.mjs --host` | 退出 0；构建后的 `dist/index.js` 对非法 `ZX_OFFICE_MODE` 调用 `apply` 只产出禁用警告，不抛异常 |
| `npm.cmd test`（清除 `ELECTRON_RUN_AS_NODE`） | 302 pass / 0 fail |

### T02 改后 Windows 候选复验（0.29.54）

- `package.json` 从 `0.29.53` 递增到 `0.29.54`；T01 的 `0.29.53` 归档、候选清单与安装包保持不动。重建 `engine` 后，从 `runtime/native-brand-0.29.53` 原样复用两个既有 Windows 原生程序（SHA-256 分别仍为 `9040e994…cca23c8` 与 `e155e3f7…7f19ab`）；`build` 与 `pack:offline` 退出 0。
- 改后归档：`release/zx-office-0.29.54.tgz`，42,006,321 字节，SHA-256 `d2b36b61962c9c19e5e4dca19e6c7c7daeeca0d53064601abb8a4c3fb8bc1eb5`；候选清单 `apps/desktop/.desktop-build/zx-office-0.29.54/preview-plugins.json`，SHA-256 `e5c4aad40050645eb9ee218cc7d1cb00809224f0d29ff1173e9f997b4f567306`；安装包 `unsigned-artifacts/DCE SUPER HARNESS.exe`，558,983,996 字节，SHA-256 `cf14baf3eb477da19a75d095c843e21a2c90b063d3364b0a68df30ca80613fcf`。
- 打包运行 `packaging-runs/2026-12-22T07-41-48.477Z-Ldg6uM/result.json` 为 `success: true`；`node scripts/check-office-inputs.mjs --save .evidence/office-dual-runtime/T02-observed-inputs.json` 退出 0（gap 0，`--expect` 不适用于该新版本，新摘要独立保留）。
- `node scripts/desktop-test.mjs --skip-key` 在 `0.29.54` 通过（日志 `T02-desktop-test.log`）：欢迎/空 Key 进入、Word 打开—编辑—保存—回访重开、安装包摘要不变、无回环外请求。由此确认 T02 的启动模式解析和构建目标改动未破坏 Windows 默认路径。
- 未提交 Git。T02 改动与开工前已存在的 `0.29.53` 工作树改动、版本回退混在同一批文件（`src/index.ts`、`package.json`、`build.mjs` 等）；按整文件暂存会把他人的预存改动一并提交，因此已取消暂存、保留工作树，待版本回退意图确认后再按范围提交。

### 未完成与下一步

1. T02 已验收并留下 Windows 改后摘要；T01 剩余矩阵（另存取消、只读、占用、第三方改稿、退出恢复、成果卡、回访与 AI 中断、原生 Office 打开）仍待补齐。阻塞项：本机无 `pwsh`，无 `MIMO_API_KEY`。
2. T03 前置 Go/No-Go 未过（见下节）；`--target linux-x64` 仍有意拒绝，直到具备获准的离线 Linux 输入。
3. 下一步：确认版本回退与提交范围后提交 T01/T02 改动；在获准的 Linux 构建输入或构建机到位后推进 T03。

## T03 · Linux 构建与私有实例

**状态：进行中（构建输入就绪，xlsx-sidecar 已构建；完整 Linux 引擎与实例未完成）**

2026-12-22 获用户明确批准联网准备 WSL Ubuntu 24.04.2 LTS x86_64 的 Linux 输入，安装/下载包括 Node `v24.22.2`、Python `3.12.3` + lxml `5.2.1`、rustc/cargo `1.100.1`、Xvfb、Electron 所需 GTK/NSS/GBM 运行库、Noto CJK 字体、Linux Electron `44.7.0`。安装在 WSL 用户目录与系统库，未修改参考工程；安装脚本和日志留在本地 `.evidence/office-dual-runtime/linux-setup/`。

### 已完成

- 从固定 GenOffice-KW `apps/sheets/native/xlsx-engine` 复制源码到 WSL，`cargo build --release --locked` 成功：ELF 64-bit LSB x86-64，12,934,736 字节，SHA-256 `4a0840988cac2774f4ffc7d6dba254ec8e15e3eebe4af726c9a97354c9fadfde`。
- `cargo test --release --locked`：**327 passed / 0 failed**。用 Python 子进程与真实 ELF 打开合成 XLSX（`.evidence/first-1797636499272.xlsx`），返回 `sessionId` 与 sheet 信息，`close` 返回 `closed: true`，退出码 0。
- 将 ELF 放入独立暂存布局 `runtime/linux-x64/0.29.54/engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar`（`runtime/` 被忽略，不提交）。
- Linux Electron `44.7.0` 在 `xvfb-run -a` 下、未使用 `--no-sandbox` 启动隐藏 `BrowserWindow` 并输出 `ELECTRON_READY 44.7.0 152.0.7977.130`，退出 0（脚本 `step8-electron-smoke.cjs`）。
- 将 `runtime/native-brand-0.29.54` 的共享 JS 引擎复制到 `runtime/linux-x64/0.29.54/engine`（删掉 Windows EXE 副本、保留 Linux ELF），只在 Linux 副本中把 `SIDECAR_BIN` 改为不带 `.exe` 的 `xlsx-sidecar`；在 Xvfb + Linux Electron 下启动 `--web-server --web-only --web-host 127.0.0.1 --web-port 43119`：无 token 请求 `/docs/` 返回 401，带 token 返回 302，用 Cookie 跟随得到 200 与 780 字节的编辑器 HTML。
- **已修复的启动异常**：首次启动日志出现 `pendingLaunchPaths is not defined`（`lockData`）与 `controlServer is not defined`。根因是 `scripts/local-only.mjs` 的 `remove('let proxyBootstrap:', 'function revealShellWindow')` 吞掉了中间两个顶层声明；已在该区间只恢复 `let pendingLaunchPaths = collectLaunchPaths(process.argv)` 与 `let controlServer: ControlServer | null = null`，重新 `npm run engine` 并更新 Linux 暂存后重启日志不再有这两个错误，`/docs/` 仍为 401 → 302 → 200。新增 `tests/local-only.test.mjs` 的编译产物回归测试（全量 O **310 pass**）。页面静态资源可读仍不等于三端编辑器完成启动。该修复发生在 T02 的 0.29.54 候选验收之后，0.29.54 归档/安装包未重建；后续候选须包含此修复再回归。
- 修复后 Windows 回归（使用重建的 `runtime/native-brand-0.29.54` 与临时 pwsh 兼容入口）：`node scripts/native-test.mjs --single` 通过（contract.docx 打开、编辑保存重开）；`node scripts/native-test.mjs --sheets` 通过（公式、插行、选区、保存重开）。这降低了修复引入 Windows 回归的风险，但 0.29.54 安装包仍早于修复，后续候选需重建。
- Linux Electron 分别加载三端 URL（同一引擎进程，HTTP 均先 302 后 200）：`/docs/` 显示「未命名文档.docx」正文/工具条/AI 面板；`/sheets/` 显示 GenOffice Sheets、Sheet1 与公式栏；`/slides/` 显示 GenOffice Slides、幻灯片 1/1 与备注/缩略图。页面 DOM 由 `executeJavaScript` 读取，不是静态 HTML 推断。同一探针顺序新建多个 BrowserWindow 曾触发 Chromium `Trace/breakpoint trap`；三个页面**各自独立进程**均成功，需后续判断多窗口探针方式，暂不记为产品失败。
- `/docs/?path=.../original.docx` 在 Linux Electron 中打开固定合成 DOCX：标题 `original.docx`，正文显示「30 天内付款」「交付地点：上海」「签约编号 KW-001」共 18 字，并出现 Times New Roman 缺失替代字体提示。对 `.evidence/office-dual-runtime/linux-setup/edit-sample.docx` 副本执行 DOM 编辑（追加 `-HUMAN`）并 Ctrl+S：页面显示「已保存」，磁盘 `word/document.xml` 含 `KW-001-HUMAN`，副本 SHA-256 由 `c9eb7c29…1a4496` 变为 `f75bf3e1…bea7bf`，原参考样本 SHA-256 `c9eb7c29…1a4496` 未变。该证据是引擎直接路径/共享 JS 暂存验证，不是插件 T06 的租约、版本回执或双人隔离验收。
- `/sheets/?path=.../.evidence/orders-1797487382558.xlsx` 在 Linux Electron 中打开：页面显示「工作簿已完整加载——公式实时重算，行列可编辑」、Sheet1 与公式栏；配合 Linux ELF sidecar 与 327 项 Rust 测试，说明 XLSX 已走真实 Linux 原生引擎。用 Univer 调试 API 将 B2 从 2 改为 5，D2 由 20→50、D4 由 80→110；Ctrl+S 后磁盘 `sheet1.xml` 确认 B2=5、D2 公式缓存 50、D4 缓存 110，副本 SHA-256 由 `a8c6542e…15963` 变为 `c07862be…dcb61b`，原样本仍为 `a8c6542e…15963`。在全新 Linux 引擎进程重开副本，BEFORE 读到 B2=5、D2=50.00、D4=110.00 与公式 `=B2*C2`、`=SUM(D2:D3)`，确认保存后重开读回。
- 新增 `src/linux-runtime.ts`（ELF x64 校验、仅 Linux 继承 DISPLAY/XAUTHORITY 等显示环境、Linux 宿主门，以及 `startLinuxOffice`）与 `tests/linux-runtime.test.mjs`（Windows 上 4 pass + 2 条件 skip；WSL 下 6 pass）。
- `startLinuxOffice(profile, trustedOrigin, modelBridge, signal, options)` 已实现：校验 Electron 路径、暂存 engine 与 `xlsx-sidecar`（读 ELF 头确认 x64）、分配 loopback 端口与每次启动随机 token，按白名单环境启动 Electron `--web-server --web-only`。无 `DISPLAY` 时自动用 `xvfb-run -a` 拉起私有显示；有 `DISPLAY` 时继承调用方显示。302+Set-Cookie 探针确认就绪后只返回内部 URL/端口与幂等 `close()`；关闭按进程组 SIGTERM→SIGKILL，中止/失败/超时路径共用同一个 `closing` Promise，并先等待清理。electron/engine 路径经 `ZX_OFFICE_LINUX_ELECTRON`、`ZX_OFFICE_LINUX_ENGINE_ROOT` 或 options 提供。
- 在 WSL 中运行真实 `startLinuxOffice` 集成测试（不包外层 Xvfb）：返回 302 就绪响应，`close()` 后同一端口可以再次绑定（`engineExitReleasesPort` 约 1.6s 通过）；缺 Electron、启动前 abort、启动中 abort、启动超时（`startupTimeoutMs:1`）均明确拒绝，测试后 `pgrep electron`/`pgrep Xvfb` 无残留。Windows 上这些用例条件跳过，不把其算入 Windows pass。
- 新增 `scripts/build-linux.mjs` 并在 WSL Node 24 中真实执行 `node scripts/build-linux.mjs --target linux-x64 --sidecar <ELF> --offline`：清理后重建 `runtime/linux-x64/0.29.54/engine`，复制共享 JS（排除 `.exe`）、写入 0755 ELF、把 Linux 副本 `SIDECAR_BIN` 改为 `xlsx-sidecar`，并生成 `runtime/linux-x64/0.29.54/build-manifest.json`（target/platform/arch、plugin 0.29.54、engine c5fe480、protocol 1、sidecar SHA-256）。重建后 Linux `/docs/` 401→302→200 仍正常；O 全量测试 **314 pass / 2 skip**（316 项；skip 为 Windows 上条件跳过的两个真 Linux 用例）。

### 未完成

- 当前 Linux JS 是从 Windows 构建副本复制的暂存验证，不是独立 Linux 构建产物；GenOffice-KW Linux 打包、Linux 退出脚本/私有目录与 `server/instance` 接入、OCI 镜像及离线依赖交付未开始；`--target linux-x64` 仍拒绝完整构建。
- `scripts/build-linux.mjs` 目前依赖 `runtime/native-brand-<version>` 这个共享 JS 暂存，尚未从固定上游输入独立重编 Linux JS；`linux-entry.cjs`、`deploy/linux/*`、固定私有目录、内容哈希/只读权限与容器隔离均未完成。`startLinuxOffice` 已验证正常启动、关闭、自动 Xvfb、缺依赖/中止/超时清理，但尚未切换为独立的 Linux JS 构建，且尚未接入 O 的 linux-web 入口。
- T04/T06 的版本回执、租约与两人隔离仍未验证；不得把 `startLinuxOffice` 的真引擎启动测试当作它们已通过。
- 已做到三端 Linux Web 页面渲染、DOCX 编辑/保存、XLSX 编辑/重算/保存/重开读回；但未做三端各自保存/重开、共享 JS 的独立 Linux 构建产物，及 T03 的容器/实例隔离验收。

## T04 · 远程浏览器与员工隔离（合同先行）

**状态：进行中；报文合同层、O origin 守卫与 S 网关核心已开始，浏览器接入未开始**

### 已完成

- S 新增 `packages/protocol/src/office.ts` 并在协议索引导出：定义 `OfficeBootstrap`、`OfficeSession`（edit/preview）、`OfficeTicket`、`OfficeProblem`，运行时严格校验版本、精确 HTTPS origin、UUID、UTC 时间、证明令牌、字段白名单及 edit/preview 字段差异。
- O 新增 `src/office-contract.ts`：客户端只依赖自己的字段校验与 `officeProtocolCompatible`，不导入 S 包；对同一组报文做相同约束（不匹配主版本时不新建 Web 会话的入口条件已提供）。
- 共享合成样本 `test/fixtures/office-contract.v1.json` 位于 S，并逐字节复制到 O 的 `tests/fixtures/office-contract.v1.json`；两端测试都固定校验同一 SHA-256 `88a07043bc5feac603f1a7ae9e002ba9c29c6b581306bfd874b9ca9dd9ac04d9`，接受 5 个成功样本，逐字段拒绝 10 个坏样本。
- 测试：O `node --test tests/office-contract.test.mjs` 3 pass；S `node --test test/office-contract.test.ts` 3 pass；全量 O `npm.cmd test` **305 pass / 0 fail**，S `npm test` **72 pass / 0 fail**。
- O 新增 `src/office-origin.ts` 与 `tests/office-origin.test.mjs`（4 pass）：精确 Host/Origin 判定；不带 Origin 的同源请求仅限安全方法（GET/HEAD/OPTIONS，调用方仍须校验登录与资源授权）；写方法缺 Origin 或来源不匹配拒绝；iframe 消息必须 origin+Window 源+活跃绑定三者同时匹配；`frame-ancestors` 只接受精确 HTTPS app origin。全量 O 复跑 **309 pass / 0 fail**（S 未再改，仍 72 pass）。
- S 新增 `src/office/access.ts`（从受信登录派生的 `OfficePrincipal` 与含登录代次的稳定 key）、`test/fixtures/office-auth.ts`（仅测试身份提供方）、`src/office/gateway.ts` 与 `test/office-gateway.test.ts`（7 pass）。`createOfficeGateway` 目前实现：
  - `GET /v1/office/bootstrap`：返回 protocolVersion/appOrigin/editorOrigin/capabilities/limits/retention/csrfToken；
  - `POST /v1/office/sessions`：校验主站 Origin、CSRF、登录主体与静态文档种子；edit 竞争本人同类编辑器唯一写租约（409 LEASE_BUSY），preview 无票据；
  - `POST /v1/office/exchange`：仅编辑器 Origin，原子消费一次性票据，返回 tabProof；重复/过期拒绝；
  - `POST /v1/office/sessions/{id}/renew`、`DELETE /v1/office/sessions/{id}`：校验父证明、登录主体与 edit leaseEpoch；跨主体统一 404；`revokePrincipal` 撤销该主体全部会话。
  - 测试覆盖 `firstLoginWithoutCookie`、`ticketSingleUse`、`noCrossUserRoute`、`rejectUntrustedFrame`（含伪造 X-Forwarded-Origin/Host）、`ticketExpiresAfter60Seconds`、`leaseBusyAndRelease`、`logoutRevokesSessions`；S 全量 **80 pass / 0 fail**。
- O 新增 `src/web-session.ts` 与 `tests/web-session.test.mjs`（4 pass）：`OfficeWebSessionStore` 管理当前 iframe 绑定的 sessionId、parentProof、editorOrigin、mode、baseVersion、expiresAt、leaseEpoch 与 generation；`install` 会清掉旧绑定并递增代次；`acceptFrameMessage` 只接受已知消息类型（ready/bound/saved/error）、当前 sessionId/generation、精确 editorOrigin 与匹配的 Window 源；`clear`/`expire` 后旧帧消息立即失效。测试覆盖 `switchAccountClearsFrame`、`logoutClosesSocket`（绑定层）与错误来源/未知消息拒绝。O 全量 **318 pass / 2 skip**（320 项）。
- S 新增 `src/office/instances.ts` 与 `test/office-instances.test.ts`（2 pass）：`OfficeInstanceDirectory` 按主体与登录代次提供受控静态实例（仅 loopback HTTP、内部 token、profileDir），支持 `forPrincipal`/`invalidate`/`list`，拒绝重复主体或非 loopback 种子。
- S 新增 `src/office/proxy.ts` 与 `test/office-proxy.test.ts`（2 pass）：`proxyOfficeRequest` 只转发 accept/content-type/content-length/range/if-none-match/if-modified-since 白名单头，剥离 Cookie、Authorization、Origin、Referer 与全部 X-Office 证明头，注入目标内部凭据；响应强制 `cache-control: no-store`、剥离 `set-cookie`，并拒绝 absolute-form 越界 origin。S 全量 **84 pass / 0 fail**。
- S 新增 `src/office/listener.ts` 与 `test/office-listener.test.ts`（2 pass）：`startOfficeListener` 只挂载 gateway 的 `/v1/office/` 路由（其他路径 404），返回端口与幂等 `close()`；`createOfficeGateway` 配置 `instances` 时，主体没有受控实例会返回 503 `INSTANCE_UNAVAILABLE`。S 全量 **86 pass / 0 fail**。
- S gateway 新增 `verifyTabProof(sessionId, tabProof)`：只对已兑换、未撤销、未过期且 hash 匹配的编辑器会话返回 `instanceId` 与 `expiresAt`，错误证明/登出后返回 undefined；新增 `tabProofVerifiesOnlyTheCurrentEditorSession` 测试。S 全量 **87 pass / 0 fail**。
- S `proxy.ts` 新增 `proxyOfficeEditorRequest`：先 `verifyTabProof`，再按 `instanceId` 找受控实例并调用 `proxyOfficeRequest` 注入内部 token；新增 `office-editor-proxy.test.ts`（1 pass）用假上游验证路径/查询串转发、内部 Authorization、浏览器 Cookie 与 tabProof 不达上游、错误证明与撤销后 401。S 全量 **88 pass / 0 fail**。
- O 新增 `src/office-instance.ts` 与 `tests/office-instance.test.mjs`（1 pass）：`OfficeInstance` 组合 `startLinuxOffice` 与 `OfficeWebSessionStore`，只允许启动一次、暴露内部 URL、绑定 session、接收帧消息、幂等 `close()`；测试用注入的假启动器验证生命周期与错误来源拒绝。O 全量 **319 pass / 2 skip**（321 项）。
- 编辑器域代理现在同时注入内部 Authorization 与引擎认证 Cookie `genoffice_web_token_<port>=<token>`（由实例 baseUrl 端口推导）；假上游测试同步断言该 Cookie。
- WSL 真实联调通过（`step22-real-gateway-e2e.mjs`）：`startLinuxOffice` 启动真实 Linux 引擎 → `startOfficeListener` + `OfficeInstanceDirectory` → bootstrap → 创建 edit 会话 → 一次性票据兑换 tabProof → `proxyOfficeEditorRequest` 代理访问真实引擎；`/docs/` 200/780 字节、`/sheets/` 200/750 字节、`/slides/` 200/1005 字节且均为 HTML；错误 tabProof 返回 401；结束后无 Electron/Xvfb 残留。该联调是 HTTP 网关/代理/引擎链路，不是浏览器 iframe 或 WSS 验收。
- S 新增 `src/office/ws.ts` 与 `test/office-ws.test.ts`（2 pass）：`attachOfficeWebSocket` 校验 Upgrade Origin 与首帧 `{sessionId, tabProof}`（默认 5 秒超时），成功后发 `{type:'ready'}`；错误证明/超时以 1008 关闭；gateway `onSessionRevoked` 在登出/删除时关闭对应 socket；断开后同一 tabProof 可重连。S 全量 **90 pass / 0 fail**。
- `startOfficeListener` 现在默认挂载 WSS（`webSocket:false` 可关闭，`webSocketAuthTimeoutMs` 可配），`close()` 同时清理 WebSocket；WSL 真实联调脚本新增 gateway WebSocket 首帧认证并得到 `GATEWAY_WS_READY`，随后 `/docs/`、`/sheets/`、`/slides/` 仍 200。
- S 新增 `src/office/enable.ts` 与 `test/office-enable.test.ts`（3 pass）：`enableOfficeWeb` 默认关闭，`ZHIXUN_OFFICE_WEB=1` 时要求 `ZHIXUN_OFFICE_APP_ORIGIN`/`ZHIXUN_OFFICE_EDITOR_ORIGIN`，用现有开发凭据派生主体并启动独立监听器；`src/main.ts` 在显式启用时启动并在 stop/错误路径关闭。当前 main 未提供文档种子，因此仅 bootstrap 可用，创建会话仍 404；S 全量 **93 pass / 0 fail**。
- `enableOfficeWeb` 新增 `ZHIXUN_OFFICE_WEB_CONFIG` JSON 配置：按 `subjectId` 映射到已认证主体，加载 `documents`（documentId/editor/displayName/version）与 `instances`（id/generation/baseUrl/token/profileDir），未知 subjectId 报错。新增配置加载测试：bootstrap 后创建 edit 会话返回 201。S 全量 **94 pass / 0 fail**。
- S 新增 `startOfficeEditorListener`（`src/office/listener.ts`）：独立编辑器域 HTTP 监听器，从 `X-Office-Session-Id` / `X-Office-Tab-Proof` 读取证明，缺证明 401，有效证明交给 `proxyOfficeEditorRequest`；`office-editor-proxy.test.ts` 改为通过该监听器验证，并补缺证明 401。S 全量 **94 pass / 0 fail**。
- O `src/office-start.ts` 新增 Web 客户端函数：`officeWebBootstrap`（读取 `/v1/office/bootstrap` 并用 `parseOfficeBootstrap` 校验）、`createOfficeWebSession`（带 CSRF 创建会话并解析）、`exchangeOfficeWebTicket`（向编辑器域兑换 tabProof）；新增 `tests/office-start-web.test.mjs`（3 pass）用 fake fetch 验证 URL、credentials、CSRF 与错误映射。O 全量 **322 pass / 2 skip**（324 项）。
- O `src/web-session.ts` 新增 iframe 握手 helper：`parseOfficeFrameReady` 校验子窗 `ready` 的 nonce（16–256 字符），`officeFrameInitMessage` 生成父窗 `init`（nonce/sessionId/ticket），仅 edit 会话可生成；`tests/web-session.test.mjs` 增补 1 项。O 全量 **323 pass / 2 skip**（325 项）。
- O `OfficeWebSessionStore` 新增 `acceptReady(message, now)`：只有当前 origin/source/session/generation 且 nonce 合法时才返回 init 消息；clear 后返回 undefined。`tests/web-session.test.mjs` 增补 1 项。O 全量 **324 pass / 2 skip**（326 项）。
- S `startOfficeEditorListener` 新增 `/v1/office/exchange` 路由（交给 gateway），其余带 tabProof 的请求走代理；`office-editor-proxy.test.ts` 改为从编辑器域监听器兑换票据。
- 新增 Electron HTTPS iframe 实测（`step23-iframe-browser.mjs`，自签证书 + host-resolver 模拟 app/editor 两域）：父页 bootstrap→创建 edit 会话→加载编辑器域 `/office/start`→子页发 ready/nonce→父页回 init→子页在编辑器域兑换票据→带 tabProof 取 `/docs/`，返回 200 与 `Fake Docs`（假上游，57 字节）。该测试验证真实浏览器 iframe 握手与编辑器域兑换/代理链路；未接真实 Linux 引擎、未做双员工隔离。
- 上述 iframe 测试已升级为真实 Linux 引擎：`startLinuxOffice` 启动引擎，实例目录指向真实 loopback 端口与 token；同一 Electron HTTPS iframe 链路取 `/docs/` 返回 200、780 字节、标题 `GenOffice Docs`，`IFRAME_BROWSER_E2E_OK`；测试后无 Electron/Xvfb 残留。仍未做双员工隔离、三端 iframe 与真实 HTTPS 域装配。
- iframe 测试新增浏览器级双账号隔离断言：bob 用自身测试凭据为 alice 文档创建会话返回 404（`ISOLATION_RESULT {"status":404}`），alice 的 iframe 链路仍 200；仍非完整双员工隔离验收（未覆盖 bob 独立实例、WSS 双连接、三端）。
- iframe 子页在票据兑换后新增浏览器 WebSocket 测试：连接主站 `/v1/office/ws`（Origin=editorOrigin），首帧发送 `{sessionId, tabProof}`，收到 `{type:'ready',sessionId}`，父页得到 `WS_RESULT {"ready":true}`。该测试覆盖真实浏览器 Origin 与 WSS 首帧认证；未覆盖多连接/断线重连的浏览器级行为（单测已覆盖）。

### 未开始

- S 的 gateway 目前是内存态、仅覆盖 bootstrap/session/exchange/renew/delete 核心；`startOfficeListener` 已接入 `src/main.ts` 显式启用，配置可提供文档种子/实例，`startOfficeEditorListener` 已提供编辑器域 HTTP 监听器（含 exchange 路由），但尚未接入 main 的 HTTPS 域装配，未实现文件/提交/版本等资源，也没有持久化与重启恢复。O 的 `office-instance` 只是控制器，`office-start` Web 客户端与 iframe 握手 helper/`acceptReady` 尚未接入 `src/index.ts` 的 linux-web 入口、三端 iframe 与消息通道。WSL 真实联调已证明网关→代理→Linux 引擎 HTTP 链路、gateway WSS 首帧认证、Electron HTTPS iframe 握手/兑换/真实引擎取文档与浏览器 WSS 首帧 ready；完整双员工隔离（独立实例/双 WSS）、三端 iframe 与正式 HTTPS 域装配仍未完成；不得把该联调当作完整远程浏览器验收。

### T05 · 浏览器文件与可重试保存（开始）

- S 新增 `src/office/documents.ts` 与 `test/office-documents.test.ts`（4 pass）：内存文档存储支持创建、按主体查询/列表、不可变版本历史与下载字节副本；commit 复算 SHA-256，要求 expectedVersion 匹配否则 409 VERSION_CONFLICT；同一 operationId 同输入重放返回原回执且不新增版本，不同输入 409 OPERATION_REUSED；拒绝空文件/超限文件/跨主体操作。S 全量 **98 pass / 0 fail**。
- 尚未实现：文件系统/加密卷持久化、leases、operations/documents/versions 的 HTTP 资源、上传/下载/删除、浏览器工作副本、冻结/恢复点与 UI 接入。T05 仍未通过验收。
- gateway 新增 T05 HTTP 资源（需 `OfficeGatewayOptions.documentStore`）：`GET/POST /v1/office/documents`、`POST /v1/office/commits`、`GET /documents/{id}/versions`、`GET /documents/{id}/versions/{version}/download`；创建/提交用 JSON base64 测试载荷，带主站 Origin/CSRF、主体隔离、404/409 映射。新增 `test/office-documents-http.test.ts`（1 pass）；S 全量 **99 pass / 0 fail**。
- `OfficeDocumentStore` 操作记录增加 `principalKey`/`kind`，新增 `operation(principal, operationId)` 与 `listOperations(principal)`；gateway 新增 `GET /v1/office/operations/{operationId}` 与 `GET /v1/office/operations`，提交后回执可查（version 2），跨主体 404。S 全量 **99 pass / 0 fail**。
- gateway `POST /v1/office/sessions` 现在也接受 `documentStore` 中按主体创建的文档（静态文档种子优先），文档快照的 editor/version 会校验并成为会话 baseVersion；HTTP 测试新增“创建文档→preview 会话 baseVersion=1”。S 全量 **99 pass / 0 fail**。

## 交接说明

- 先读 R1 的“Code Agent 接手说明”、根目录及 `plugin-project/zx-office/AGENTS.md`，再读本索引。
- 开工时先复核 `git status`、本索引、`.evidence/office-dual-runtime/` 与本轮构建任务；不得清理其他任务文件或重置 Git 历史。
- T02 已验收：运行模式、构建目标、路径保护与 Windows 候选 `0.29.54` 回归通过；该候选早于 `local-only` 启动声明修复，后续 Windows 候选需重建并回归。
- T03 进行中：WSL Linux 输入、Linux `xlsx-sidecar` ELF、三端页面、DOCX/XLSX 编辑保存、`startLinuxOffice`、`build-linux.mjs` 与 `linux-runtime` 测试已实测；独立 Linux JS 构建、`linux-entry.cjs`、`deploy/linux/*`、容器隔离与 `src/index.ts` linux-web 接入未完成。
- T04 进行中：S 网关/实例/代理/监听器/WSS/main 显式启用与 O web-session/office-instance 已实现并单测；WSL 真实联调已通 gateway→tabProof→编辑器域代理→Linux 引擎 HTTP 与 gateway WSS 首帧认证；浏览器 iframe、双员工隔离、文件/提交/版本资源、持久化与重启恢复未完成。
- T05 进行中：S `office/documents.ts` 内存文档/版本/回执与 gateway `/documents`、`/commits`、`/operations`、版本列表/下载 HTTP 资源已实现并通过 S 全量 99 pass；文件系统/加密卷持久化、leases、上传/删除、浏览器工作副本与 UI 未完成。
