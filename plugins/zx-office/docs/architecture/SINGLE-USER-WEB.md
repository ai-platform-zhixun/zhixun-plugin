# 单用户 Web 部署需求与设计（0.30.18）

[开发验收及证据](../verification/SINGLE-USER-WEB.md)

关联 P07、P09、U01。按用户确认的 GenOffice 社区 Web 方案执行。原 [Linux 接入](SHARED-PACKAGES.md) 的单用户、可信域名、私有目录和静态授权规则继续有效。

## 需求评审

1. P0 管理员离线部署到 Windows x64 或 Linux x64，一份本机归档带同版 Web 插件、引擎、Electron 和原生表格程序。一次配置私有路径和 DSH 授权，启用时启动，停用释放端口。跨平台、版本冲突或缺少原生组件应在接收请求前失败。保持旧 Linux 环境变量和外置 Electron 入口。回滚使用上一完整配套版本及独立数据备份。
2. P0 一名员工使用浏览器从已授权工作台打开三种文档，编辑、保存、重开，重启后内容仍在，撤权后原访问失效。原件与工作副本分离，失败保留可恢复内容。观察从启动到就绪、手工配置次数、重开丢失及错误覆盖次数，丢失和错误覆盖均不允许。Windows 登录会话与无人值守分开验收。
3. P0 现有 Windows 桌面仍由宿主内嵌启动，原有文件、模型与会话不变。保留 Linux Web 的文件保护和宿主管理。不开 MCP，不做打印、多人共享、Docker 或额外登录，不替换正式预装。

## 设计评审

员工层沿用同一 DSH 面板。业务层按进程平台选择原生运行时，共用 GenOffice 的 web-server 和 web-only 入口，在回环地址运行。Linux 无显示时使用 Xvfb，Windows 使用隐藏窗口。智能执行层复用宿主模型桥。治理层仍由主站签发短期授权，隔离程序和数据目录，服务端校验版本与平台，限制子进程环境和进程树。桌面与 Web 的恢复写入目标不同，Web 的检查点只注入服务端副本。

插件市场限制包体积，故保留轻量 Web 包，发布时同时生成每平台完整服务归档。选择原生进程，复用现有桌面构建输入和同一份服务逻辑。容器按人分配推迟到多人阶段。安装与停止不改系统服务、账号、证书、DNS 或正式主站。开发验收使用隔离身份，不推定生产可用。

## 离线部署

管理员在服务器使用 Node.js 24.9 及以上 24.x、系统 tar，以及从可信发布渠道取得的 [安装工具](../../deploy/install-web.mjs)、同次构建的 `zx-office-0.30.18-comparison.json` 和本机对应的 `zx-office-engine-0.30.18-windows-x64.tar.gz` 或 `zx-office-engine-0.30.18-linux-x64.tar.gz`。清单和服务归档放在同一目录。摘要可防错包，清单本身须来自可信渠道。将以下命令放在管理员控制的私有部署目录执行，避免程序和上传文件混放。

```shell
node install-web.mjs zx-office-0.30.18-comparison.json ./office-runtime
```

工具按当前 Node 平台选择归档，校验 SHA-256、平台、版本、协议、内含 Web 插件和表格程序。在私有暂存目录解压，成功后改名，已有版本会拒绝覆盖。输出 `ZX_OFFICE_BUNDLE` 绝对路径与插件文件路径。该工具不修改系统服务、证书、持久数据和 DSH 配置。

1. 仅允许管理员写入程序目录。专用低权限 DSH Node 进程必须能读取和执行程序，在独立的 `ZX_OFFICE_DATA` 目录拥有读写权限。Windows 使用本地 NTFS、私有 ACL 和可用的登录会话。Linux 准备 Electron 系统库、中文字体、无显示环境的 Xvfb 与 xauth。确保 Chromium 沙箱可用。两端均已随包提供 Electron，无需联网安装。
2. 安装输出的 `zx-office-0.30.18-web.tgz` 到兼容的 DSH Web 宿主。给专用服务进程设置输出的 `ZX_OFFICE_BUNDLE`，以及 [原接入表](SHARED-PACKAGES.md#linux-接入边界) 中的 `ZX_OFFICE_PARENT`、`ZX_OFFICE_EDITOR`、`ZX_OFFICE_TLS_KEY`、`ZX_OFFICE_TLS_CERT`、`ZX_OFFICE_KEY`、`ZX_OFFICE_DATA`。端口 `ZX_OFFICE_PORT` 缺省 9443。Linux 仍接受 `ZX_OFFICE_LINUX_BUNDLE`，同时配置必须一致。旧的 `ZX_OFFICE_LINUX_ELECTRON` 会覆盖包内程序，新部署应清除。无引擎目录配置时维持外置服务模式。
3. 主站需有同源授权接口 `GET /plugin-static/{accessId}/plugins/zx-office/launch`，用包内 `launch.mjs` 的 `createLauncher` 绑定指定的 mainId、userId 和 workbenchId，校验会话、静态授权、到期与撤销。仅允许一个已授权用户。使用同站不同域的 HTTPS，代理编辑器到回环 HTTPS 服务，保留 Host、Origin、Cookie 和 WebSocket 升级。禁止转发私有 Electron 端口和引擎令牌。正式主站部署另验。
4. 启用插件后等待 `zx-office ready`，在 DSH 工作台依次上传、修改、保存、重开 docx、xlsx、pptx。关闭再启用检查历史，撤权后检查无法继续操作。切换版本先停止旧服务、备份私有数据、更新授权配对，然后一起切换插件和引擎目录。失败时保持原版和数据备份，切回原目录和配套插件。不要并行启动两个进程共用同一数据目录。

## 开发复验

在已配置离线工具链的 Windows 构建机及 Ubuntu WSL 上运行。Windows 验收使用本机 OpenSSL 生成临时证书。若本机默认配置路径缺失，在 PowerShell 会话内设置 `$env:OPENSSL_CONF=Join-Path (Split-Path (Get-Command openssl.exe).Source) "../ssl/openssl.cnf"` 并确认文件存在。本机 Chrome 加载隔离主站，模拟宿主提供合成会话与模型。Web 包在临时宿主中离线安装，实际运行对应归档中的 Electron 与表格程序。完整 Linux 及桌面复验执行原双端命令。

```powershell
npm.cmd run pack:all
npm.cmd test
npm.cmd run verify:web -- --windows
npm.cmd run verify:web -- --windows --save-as
npm.cmd run verify:web -- --windows --recoveries
npm.cmd run verify:dual
```
