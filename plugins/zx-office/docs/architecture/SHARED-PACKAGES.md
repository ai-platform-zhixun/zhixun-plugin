# zx-office 0.30.1 共用工程与单用户验收

2026-12-22 开发候选。原双环境 PRD 的生产隔离、模型授权、版本回执及内网验收要求继续有效。本轮先让一个员工用浏览器在 Linux 上完成三类文件手工编辑，并保持 Windows 桌面开发路径。正式预装仍为 0.21.8。禁止把开发服务开放给多名员工或用于真实企业材料。

## 需求与取舍

| 优先级和场景 | 可观察结果 | 失败与保护 |
| --- | --- | --- |
| P0 维护人员改一个编辑器或公共面板 | 一次 pack:all 输出同版本双包和 Linux 服务，解包核对相同文件及引擎版本 | 任一环节失败退出非零，禁止将缺件或混合版本投入使用 |
| P0 员工打开 Word、Excel、PPT | 上传一次或从最近记录打开，编辑器收到的路径为虚拟路径，手改内容能保存、下载、重开 | 无权限拒绝，不允许任意系统路径，不把原件当保存目标。保存无确认时不宣告成功 |
| P0 页面关闭与回访 | 返回首页时保留未保存修改，替换同类文件时可以取消。已保存文件在服务重启后可回访 | 断开后提示先保护未保存内容。重连不能推定未保存内容已恢复 |
| P0 原 Windows 用户 | 原有文件对话框、模型入口、本机文件与归档不变 | 新旧目录冲突立即停止，不静默替换文件或预装清单 |
| 后续生产准入 | 正式授权、权限撤销、模型、会话、恢复和多人隔离逐项通过 | 未验证前仅用合成数据，不把手工编辑结果外推为全部能力一致 |

用户操作按打开、修改、保存、下载、重开五步核对。记录是否重复上传、手工返工和原件被覆盖。未采集实际员工完成时间或效率收益。

## 工程和职责

- 员工使用层共用 src/home.tsx、src/sheets.tsx 的 FilePanel、src/client.tsx 的 OfficeView、主题、模板浏览和编辑器。两包由 scripts/build-client.mjs 构建唯一入口 src/client.tsx。选择同一个面板并仅在模块包装中声明平台，归档检查逐字节比较面板代码。放弃两套独立面板，避免工作台导航、继续编辑和未保存保护各自演变。src/web/files.ts 负责授权和浏览器文件传输。桌面继续走 DSH 本地 Host。桌面 Word 最近文件始终交给编辑器按当前打开文件判定，宿主最近一次状态仅用于展示。保留一个插件标识和一个版本号，两个同名包按宿主分发，不能混装。
- 专业业务层由 scripts/engine.mjs 构建同一 GenOffice-KW 渲染器。Windows 使用原生文件和 PE 辅助程序。Linux 用 scripts/build-linux.mjs 配对 x64 ELF、Xvfb 和 Electron 的 web-only 模式。仅服务进程访问内部端口及引擎令牌。浏览器无需安装 Electron。
- 智能执行层保留桌面原有能力。Web 复用内置技能，尚未接入正式模型、员工技能库、附件和历史会话服务。MCP 关闭。不能把模拟身份当成企业模型授权。
- 企业治理层由主站校验主体和工作台权限，src/web/launch.mjs 发放 30 秒单次授权。src/web/access.ts 校验来源、签名、有效期和重放。src/web/service.ts 只监听回环，使用 HttpOnly、Secure、SameSite=Strict 会话。src/web/wire.ts 限制通道及文件标识。每个实例仅绑定一名测试用户，每种编辑器最多一个活动连接，重复连接不得抢占。没有多租户、配额、杀毒、审计、跨进程锁、正式网关撤权或企业备份保证。

原方案中的服务端网关原型未承担本次实际编辑器流量。此次把 Linux 配套服务随公共工程构建，避免让 Windows 安装包依赖服务器。正式上线前仍需与智询的身份、网关和实例生命周期集成。

## 已配置的本机构建机

Windows x64，Node.js 24.22.2、npm、PowerShell 7、tar、Rust MSVC 离线工具链。相邻仓库保留桌面 DSH 与 Web 测试框架。AI_Project_Dev/KnowWork-research 下使用已有 GenOffice、GenOffice-KW 和 KnowWork 及其锁定的本机依赖。引擎基线 c5fe4804f1f54c0a79defd3c9160983946ee7359。Linux x64 在 WSL Ubuntu，Node 位于 ~/.local/bin，表格程序位于 ~/.local/zhixun-build/xlsx-target/release/xlsx-sidecar，Electron 44.7.0、xvfb-run 与 openssl 已离线配置。依赖由 scripts/dev-paths.mjs 指向本机输入。未新增在线安装步骤。

单位母版及预览在 src/skills/committee-minutes/assets 和 src/templates/open-source-review，验收输入在 tests/word/common 与 tests/word/templates 各专项的数据目录。这些本地资料、运行时、工具链、旧归档和凭据均不随 Git 分发。新构建机需单独准备有权使用的离线输入。生成的内网包含模板及预览，不对外上传。

```powershell
Set-Location D:\AI_Project\zhixun-desktop
node scripts/link-office.mjs
Set-Location D:\AI_Project\zhixun-plugin\plugins\zx-office
node --test ../../tests/office-migration.test.mjs
npm.cmd test
npm.cmd run pack:all
npm.cmd run verify:dual
```

脚本按 Windows 编辑器、原生表格、Linux 暂存、桌面包、Web 包和归档对照顺序执行。单独 pack:desktop 和 pack:web 复用已有运行时。改编辑器后应执行 pack:all。npm.cmd run dev 使用桌面候选清单，桌面安装验收继续用 scripts/package.ps1 和 scripts/desktop-test.mjs。Web 验收要求已在相邻 zhixun-web/zhixun 完成主站 build，使用本机 Chrome、项目 DSH 实际页面与测试身份、临时证书及合成文件，退出后删除临时用户目录和证书。

| release 下的交付物 | 使用位置 |
| --- | --- |
| zx-office-0.30.1.tgz | Windows 桌面 DSH 0.2.2-rc.5 |
| zx-office-0.30.1-web.tgz | Web DSH 0.3.0-rc.2 原生主面板，React 18.3.1 |
| zx-office-engine-0.30.1-linux-x64.tar.gz | Linux 服务，独立部署，不能安装到插件市场 |
| zx-office-0.30.1-comparison.json | 整包摘要、主面板代码摘要、渲染器路径和内容的分组摘要 |

## Linux 接入边界

引擎与主站使用同站不同域名、可信 TLS，反向代理需透传 Host、Origin、Cookie 及 WebSocket 升级。用独立低权限用户在隔离环境解压服务包，赋予 engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar 执行权限。服务目录用 node server.cjs 启动。配置如下。

| 变量 | 约定 |
| --- | --- |
| ZX_OFFICE_PARENT、ZX_OFFICE_EDITOR | 主站和编辑器 HTTPS 来源，不带路径和尾斜杠 |
| ZX_OFFICE_TLS_KEY、ZX_OFFICE_TLS_CERT | Linux 私钥、证书文件绝对路径 |
| ZX_OFFICE_KEY | 与授权端共用的服务端随机密钥，至少 32 字符，每次实例启动重新配对，禁止传给浏览器 |
| ZX_OFFICE_DATA | 单用户私有持久目录，原件与工作副本分开保存。不得放在程序解压目录或对外静态目录 |
| ZX_OFFICE_LINUX_ELECTRON、ZX_OFFICE_PORT | Linux Electron 绝对路径和内部 HTTPS 端口，默认 9443 |

主站须接入同源 POST /zx-office/launch。配套 launch.mjs 的 createLauncher 需要 parent、editor、subject、key。调用返回的处理器时，第三个参数的 subject、officeEnabled 来自主站服务端的已授权会话。生产主站此路由尚未接入。开发验收脚本用隔离身份提供此路由。Web 包单独安装不会自行启动 Linux 服务。

内部 POST /exchange 交换授权。GET /files 列出副本，POST /files 接受最多 16 MiB 的 DOCX、XLSX、PPTX 或新建请求。GET /download 根据种类及不透明文件 ID 读取已保存工作副本，original 参数可读原件。浏览器另存使用下载，跨设备刷新后只找回已保存内容。编辑器连接使用 HTTPS 和 WSS。浏览器不得获取引擎令牌或指定真实保存路径。

## 验收记录

[双端对照和未验项](../verification/SHARED-PACKAGES.md)。正式部署前逐项补验，不能仅用相同渲染器摘要推断所有宿主行为。

## 内置技能的单人范围

同一员工查看、停用或按名读取编辑器内置技能时，两端复用 officeSkills 和 discoverOffice 策略。Web 仅通过已授权的主站请求访问插件自带内容，禁止读取专用模板正文、任意路径或员工技能库。服务失败显示不可用，手动编辑继续。自动模型路由、智能执行与正式会话仍依赖宿主授权，不能用空结果冒充已接通。

整轮回归以 pack:all 留下的比较报告为准。verify:dual 在运行前后重新解包核对，同版本单端重打导致的摘要变化必须失败，重新执行双包构建才能建立新基线。仅在归档验证成功的前提下启动桌面离线包及 Web 真实编辑用例。

离线安装测试在独立临时目录从本地 Web 归档安装，按包导出的 zx-office/client 提供主面板。双端按各自 DSH 源码的兼容性函数测试正向和反向匹配，禁止使用豁免。此检查不替代企业市场上传、分发与权限变更验收。
