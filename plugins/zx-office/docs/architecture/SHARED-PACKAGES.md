# zx-office 0.30.5 共用工程与单用户验收

2026-12-23 开发候选。原双环境 PRD 的生产隔离、模型授权、版本回执及内网验收要求继续有效。本轮先让一个员工用浏览器在 Linux 上完成三类文件手工编辑，并保持 Windows 桌面开发路径。正式预装仍为 0.21.8。禁止把开发服务开放给多名员工或用于真实企业材料。

## 需求与取舍

| 优先级和场景 | 可观察结果 | 失败与保护 |
| --- | --- | --- |
| P0 维护人员改一个编辑器或公共面板 | 一次 pack:all 输出同版本双包和 Linux 服务，解包核对相同文件及引擎版本 | 任一环节失败退出非零，禁止将缺件或混合版本投入使用 |
| P0 员工打开 Word、Excel、PPT | 上传一次或从最近记录打开，编辑器收到的路径为虚拟路径，手改内容能保存、下载、重开 | 无权限拒绝，不允许任意系统路径，不把原件当保存目标。保存无确认时不宣告成功 |
| P0 页面关闭与回访 | 返回首页时保留未保存修改，替换同类文件时可以取消。已保存文件在服务重启后可回访 | 断开后提示先保护未保存内容。重连不能推定未保存内容已恢复 |
| P0 编辑期间 Linux 工作副本被其他进程替换或移走 | 活动编辑器提示变化，可保留编辑、另存副本或载入新版本。保存时再校验，冲突自动另存并明确告知文件名，下载包含本人编辑 | 不覆盖外部内容，不因一份副本缺失阻断其他文件。载入前未保存修改必须先另存成功，未授权或保存失败时不得切换 |
| P0 员工在三个编辑器选择宿主技能 | 菜单显示允许手动使用的技能，停用后不能选取，恢复后可手选。只有已获自动授权的技能可参与自动发现 | 不调用个人文件路径，禁止绕过管理员和用户限制。技能撤销后不得返回正文，技能服务缺失时内置能力和文件编辑可用 |
| P0 原 Windows 用户 | 原有文件对话框、模型入口、本机文件与归档不变 | 新旧目录冲突立即停止，不静默替换文件或预装清单 |
| 后续生产准入 | 正式授权、权限撤销、模型、会话、恢复和多人隔离逐项通过 | 未验证前仅用合成数据，不把手工编辑结果外推为全部能力一致 |

用户操作按打开、修改、保存、下载、重开五步核对。记录是否重复上传、手工返工和原件被覆盖。未采集实际员工完成时间或效率收益。

## 工程和职责

- 员工使用层共用 src/home.tsx、src/sheets.tsx 的 FilePanel、src/client.tsx 的 OfficeView、主题、模板浏览和编辑器。两包由 scripts/build-client.mjs 构建唯一入口 src/client.tsx。选择同一个面板并仅在模块包装中声明平台，归档检查逐字节比较面板代码。放弃两套独立面板，避免工作台导航、继续编辑和未保存保护各自演变。src/web/files.ts 负责授权和浏览器文件传输。桌面继续走 DSH 本地 Host。桌面 Word 最近文件始终交给编辑器按当前打开文件判定，宿主最近一次状态仅用于展示。保留一个插件标识和一个版本号，两个同名包按宿主分发，不能混装。
- 专业业务层由 scripts/engine.mjs 构建同一 GenOffice-KW 渲染器。Windows 使用原生文件和 PE 辅助程序。Linux 用 scripts/build-linux.mjs 配对 x64 ELF、Xvfb 和 Electron 的 web-only 模式。仅服务进程访问内部端口及引擎令牌。浏览器无需安装 Electron。
- 智能执行层保留桌面原有能力。Web 复用内置技能。托管启动可连接宿主模型和 Word 会话，未连接时仅可手动编辑。真实企业模型、员工技能库、外部聊天附件和全局历史仍待联调。MCP 关闭。不能把模拟身份当成企业模型授权。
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
| zx-office-0.30.5.tgz | Windows 桌面 DSH 0.2.2-rc.5 |
| zx-office-0.30.5-web.tgz | Web DSH 0.3.0-rc.2 原生主面板，React 18.3.1 |
| zx-office-engine-0.30.5-linux-x64.tar.gz | Linux 服务，独立部署，不能安装到插件市场 |
| zx-office-0.30.5-comparison.json | 整包摘要、主面板代码摘要、渲染器路径和内容的分组摘要 |

## Linux 接入边界

引擎与主站使用同站不同域名、可信 TLS，反向代理需透传 Host、Origin、Cookie 及 WebSocket 升级。用独立低权限用户在隔离环境解压服务包，赋予 engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar 执行权限。只需手工编辑时，在服务目录用 node server.cjs 启动。需要模型和会话时按下方托管模式启动。配置如下。

| 变量 | 约定 |
| --- | --- |
| ZX_OFFICE_PARENT、ZX_OFFICE_EDITOR | 主站和编辑器 HTTPS 来源，不带路径和尾斜杠 |
| ZX_OFFICE_TLS_KEY、ZX_OFFICE_TLS_CERT | Linux 私钥、证书文件绝对路径 |
| ZX_OFFICE_KEY | 与授权端共用的服务端随机密钥，至少 32 字符，每次实例启动重新配对，禁止传给浏览器 |
| ZX_OFFICE_DATA | 单用户私有持久目录，原件与工作副本分开保存。不得放在程序解压目录或对外静态目录 |
| ZX_OFFICE_LINUX_BUNDLE | 仅在托管模式为专属 Linux DSH Node 进程设置。指向同版本引擎包解压目录，包含 server.cjs 和 build-manifest.json。只允许管理员更改该目录，禁止放在可上传文件的位置 |
| ZX_OFFICE_LINUX_ELECTRON、ZX_OFFICE_PORT | Linux Electron 绝对路径和内部 HTTPS 端口，默认 9443 |

主站须在已有静态授权内接入同源 GET /plugin-static/{accessId}/plugins/zx-office/launch，部署方式见下文。未向正式主站发布该接口。开发验收脚本使用隔离身份。Web 包单独安装不会自行启动 Linux 服务。

内部 POST /exchange 交换授权。GET /files 列出副本，POST /files 接受最多 16 MiB 的 DOCX、XLSX、PPTX 或新建请求。GET /download 根据种类及不透明文件 ID 读取已保存工作副本，original 参数可读原件。浏览器另存使用下载，跨设备刷新后只找回已保存内容。编辑器连接使用 HTTPS 和 WSS。浏览器不得获取引擎令牌或指定真实保存路径。

## 验收记录

[双端对照和未验项](../verification/SHARED-PACKAGES.md)。正式部署前逐项补验，不能仅用相同渲染器摘要推断所有宿主行为。

## 内置技能的单人范围

同一员工查看、停用或按名读取编辑器内置技能时，两端复用 officeSkills 和 discoverOffice 策略。Web 仅通过已授权的主站请求访问插件自带内容，禁止读取专用模板正文、任意路径或员工技能库。服务失败显示不可用，手动编辑继续。自动模型路由、智能执行与正式会话仍依赖宿主授权，不能用空结果冒充已接通。

整轮回归以 pack:all 留下的比较报告为准。verify:dual 在运行前后重新解包核对，同版本单端重打导致的摘要变化必须失败，重新执行双包构建才能建立新基线。仅在归档验证成功的前提下启动桌面离线包及 Web 真实编辑用例。

离线安装测试在独立临时目录从本地 Web 归档安装，按包导出的 zx-office/client 提供主面板。双端按各自 DSH 源码的兼容性函数测试正向和反向匹配，禁止使用豁免。此检查不替代企业市场上传、分发与权限变更验收。

## 0.30.2 的单人宿主接入设计

原 Web 宿主空入口由可选的 Linux DSH 生命周期适配器替代。使用管理员指定的本地配套引擎目录，在单员工 DSH Node 进程中启动服务，直接使用 DSH context。沿用主站授权、会话 Cookie 和编辑器通道白名单。比另配模型密钥或由浏览器调用厂商接口更符合宿主权限边界。WordSessions 和 startModelBridge 与桌面共用，编辑器保留同一选择菜单。Linux 文件 ID 绑定文档，服务端检查活动连接和工作区，再调用共享会话代码。显式独立进程启动仍只提供手工编辑，不能与托管模式争用同一端口或目录。本期不做多账号复用。

### 单员工托管部署

1. 沿用上文的 TLS、回环反代、专属身份和主站授权。每个 DSH 实例及其数据目录只绑定一个授权主体，不得共用主站密钥和用户目录。Linux 服务包中含可执行文件，须先比对 comparison.json 的 SHA-256。切换版本时停止旧服务，保留数据目录。
2. 配置专属 DSH Node 进程的 ZX_OFFICE_LINUX_BUNDLE，插件从该目录校验配套版本后启动。Web 0.3 从 modelController.catalog() 读取模型，桌面 0.2 沿用 sessionController.modelCatalog()。托管模式需要 llm、agentDefaultModel、modelController、sessionController、workspaceRegistry 和 sessions。注册失败时停止启动，核对版本与权限。不要同时运行独立 server.cjs。退出或卸载时关闭编辑连接、模型桥和引擎。若不提供托管配置，仍可使用原手工服务，模型请求会被拒绝。
3. 用户先取得主站签发的授权，再通过 HTTPS 交换会话。服务器用 X-ZX-Assistant 的 enabled 或 disabled 告知父页面助手是否可用，编辑器不接触密钥。父页面 POST /assistant 必须匹配允许的来源、有时限的会话以及活动编辑器与文件 ID。Word 按工作副本 ID 找回文档会话，工作区由服务器创建。原件另传产生新 ID。模型目录和流请求均使用宿主服务，切换限于当前编辑器或会话，未接入对话成果卡和全局搜索。
4. 验证命令 npm.cmd run verify:dual 默认加载已安装的 Web 插件宿主入口和隔离的 DSH 测试服务。使用 npm.cmd run verify:web -- --standalone 复验独立进程。测试适配器仅在 tests 下，不能用于实际部署。企业账号与真实模型须在授权环境单独验收。

### 对照方法与通过条件

- verify:dual 从 Web 与桌面归档分别加载面板。浏览器通过 DSH Web 主站测试页面运行，桌面在 Electron 中使用桌面 DSH 基础样式和测试插槽。对齐外部视口和实际工作区宽度，避免将侧栏宽度计入文档区域。分别比较深色和浅色下首页可见的按钮、搜索框与空状态。名称、文字、启用状态、导航选中、前景色、背景和字号须相同，位置或尺寸偏差超过 2 个 CSS 像素时失败。截图像素差另记，不据此推断所有页面视觉相同。
- 在 Office 已安装且其他 Office 会话已退出的 Windows 构建机运行 npm.cmd run verify:dual -- --office。仅复验办公应用时使用 npm.cmd run verify:web -- --office。验收脚本只打开本轮浏览器下载的合成文件。宏禁用、只读、不保存，正文、计算结果或备注不符合预期，或文件摘要变化即失败。检测到已打开的 Office 进程时停止该项，避免影响员工文件。
- 验收脚本每次重启 Linux 实例后，先从 Windows 校验端口和本轮测试证书，再由浏览器申请短时授权。若转发端口未就绪，最多等待 15 秒，证书不符则立即失败。此为测试环境就绪检查，生产反向代理需独立检查可用性。

## 0.30.3 静态工作台授权设计

取代原固定 /zx-office/launch 路由。DSH Web 的 static/prepare 为本次访问分配 /plugin-static/{accessId}/ 并限定 Cookie 路径。面板用宿主 resolveAsset 确定本次同源 plugins/zx-office/launch 路径，不读取主站令牌。主站使用打包的 launch.mjs 和已有静态授权解析器，校验本次访问的身份、状态和工作台，再签发到期时间不晚于静态授权的 30 秒单次票据。每名员工使用独立的组织、账号与实例密钥绑定。禁止用任意登录、客户端传入的身份或其他工作台的授权换票。

Linux 校验票据并将会话和编辑连接绑定到本次授权，截止时间不超过主站授权或 8 小时。主站先令本次授权失效，再向引擎发送签名撤销通知，关闭连接并拒绝未消费的票据。权限自然到期也关闭连接。该方案不改桌面原生身份流程、不转发员工登录令牌、不新增主站登录。生产身份服务和事件发送仍需部署方接入，静态模式验收用独立测试授权服务。

### 与主站的接入和升级顺序

1. 每个专属实例分别配置主站 HTTPS 来源 parent、编辑器 HTTPS 来源 editor、组织 mainId、员工 userId、工作台 workbenchId 和服务端 key。启动时用 Linux 配套归档内的 launch.mjs 创建 createLauncher，返回的处理器只放在受信服务端。密钥须与当前实例配对。生产中重启时同时轮换主站和引擎密钥，避免已消费的短票在另一进程有效。
2. 主站在现有静态资源鉴权处先验证本次 Cookie、当前登录与授权归属、是否已释放及工作台权限。只将服务端查询得到的 accessId、expiresAt（毫秒）、mainId、userId、workbenchId、enabled、plugins、released 交给处理器的第三个参数，前两个参数为 Node HTTP 请求和响应。plugins 取该员工本次实际获准的插件列表。Cookie 校验不由 launch.mjs 代办。无效时传 null。不能从客户端正文填入这些字段。静态工作台只允许 GET 和 HEAD，按同源 GET 动态返回单次票据，禁止缓存。转发时保留完整路径、Sec-Fetch-Site、Sec-Fetch-Mode、Sec-Fetch-Dest 和浏览器提供的 Origin。要求同源、cors 模式和 empty 目的地，拒绝直接跨站和地址栏导航请求。HTTPS 的 workbench-router.js 会重新发起静态请求，不透传自定义请求头。权限只来自服务端验证后的当前访问记录。
3. 撤权、退出、关闭工作台时，先停止对应访问 ID 的签发，再等待处理器的 release(accessId) 确认。该方法以 HTTPS 发送带签名的 POST /revoke，不转发员工令牌。须将 /revoke 仅提供给受信主站。服务返回 204 表示已接受，重复提交安全。网络或 TLS 故障时须记录并重试，失败不能算作立即撤权。断开前已经受理的引擎操作不保证能撤回。未收到通知时，已签发会话仍可使用到授权截止时间。
4. 先停旧服务，部署同版本引擎、授权处理器和主站路由，确认无权访问返回 403，再安装 Web 插件。0.30.2 的固定路由和票据不能和本版混用。回退时整组回退并保留用户目录。主站只提供 Java 服务时需按实际后端契约实现等价接入。当前工作区的 Web 主站工程为浏览器端，未包含该 Java 后端。已提供可执行的离线对照适配 scripts/verify-static-office.mjs，仅供合成测试使用。

### 模型和授权验收

- 常规回归在两套主机上保持离线适配。双端回归的最后一步在编辑器仍打开时调用 DSH 的静态授权释放流程，主站确认后调用 release。独立模式用 npm.cmd run verify:web -- --standalone，缩短服务端授权而不通知前端，验收主动断开行为。主站和 Linux 应保持时钟同步。对签发端未来时间的误差最多容纳 5 秒，已超过签名截止时间的授权立即失效。
- 真实模型短句专项为 npm.cmd run verify:web -- --live。仅在已授权的隔离环境和已有 MIMO_API_KEY 时使用，不自动下载依赖或启用真实模型。沿用桌面 DSH MiMo 适配器及已配置的 Flash 模型，在 WSL 托管测试进程中装配，Web 模型目录来自 Web 端控制器。三个编辑器分别从预加载接口发一条不含文件或会话历史的随机合成短句，校验模型菜单和实际流式结果。测试适配器限制每类一次，拒绝额外上下文、工具调用或非预期提示。此专项不代表企业身份或完整写作效果，工具写入由离线回归与下述独立专项覆盖。

### 真实模型写入专项

单独验收浏览器内输入合成要求、模型产生工具调用、编辑器应用更改、手动保存、下载核稿和 Linux 重启回访。先离线检查送模数据范围，再在隔离环境显式启用。仅使用本次生成的空白文档、合成文字和数字。禁止传输个人材料、企业标识、模板及既有会话，不向浏览器提供凭据。未出现真实模型工具返回、未写入目标位置、原有内容丢失或重开不符均失败。短句检查、离线脚本指令和真实写入分别记证。不改变插件运行时代码。

在配置好离线依赖、WSL Ubuntu、Microsoft Office 和 MiMo 开发凭据的 Windows 验收机上，从插件目录运行 npm.cmd run verify:dual -- --live-write --office。命令在前后复核两个插件及 Linux 引擎，先跑 Windows 原生专项，再用 Chrome 连接 Linux。可分别运行 node scripts/native-test.mjs --live-write 和 npm.cmd run verify:web -- --live-write --office 定位失败。常规 verify:dual 仍使用离线指令。真实模型返回异常时记录失败，禁止替换成固定成功结果。

两端都在新文件里手写基准内容，再从助手输入同一条合成要求。Word 在第一段后加周三通知，Excel 仅授权将 C3 改为 42 与 37 的合计，PPT 给第一页写周四备注。以模型工具调用、编辑器回执和最终保存内容为判据，允许两次生成的句子措辞不同。浏览器另验重启、下载及 Office 只读核稿。

测试宿主只向真实模型提交固定的合成要求、最小工具定义及本次新建工作表标识。合成回执只触发固定确认指令。禁止转发编辑器原始系统提示、任意用户文字、附件、工具说明或历史。拒绝目标或工具不符的返回。桌面隔离档案加载打包的插件入口，核对本地 dist 与桌面包内两个入口一致。桌面工作区与目录、主站登录和会话服务用测试实现。本专项衡量两端从输入到保存的行为，不用于判定完整上下文、业务写作质量或正式分发。

### Linux 文件冲突保护

单人私有数据目录仍只供一个服务进程使用。直接让引擎改写已公开下载的工作副本会让保存冲突时的“下载副本”也依赖覆盖该路径。改为每次连接在文件私有目录创建独立编辑文件。编辑器不接收真实路径。主机在保存回复前检查磁盘内容与打开或上次发布的内容，只有相符才替换。发现冲突时为编辑结果分配新 ID，原件、外部改稿和员工编辑分别保留。下载副本取当前编辑文件的已保存字节，常规下载仍按文件 ID 取持久版本。冲突副本作为新的最近项目出现，不复制会话。

复用共用文件栏的三秒检查与冲突操作，桌面沿用原有磁盘监视器。仅主站凭有效会话查询当前活动编辑器及对应 ID 的状态。检测到缺失时仍可保存副本，不显示载入按钮。服务端检查不依赖浏览器轮询。断开连接回收本轮编辑暂存，已保存副本保留。范围限单用户工作副本，不监视员工电脑上的上传源，不声明支持跨进程协同写入、文件锁或未保存内容崩溃恢复。

Linux 数据目录使用支持同目录硬链接和改名的私有文件系统。不要由同步盘、多个服务或员工直接共享此目录。每个活动编辑器需要一份编辑暂存，发布期间还需要一份待写文件。硬链接数异常、非普通文件及过大文件拒绝读取。保存回执须等待替换或独立副本成功。启动时识别未完成的替换，优先恢复已确认的文件，保留无法判定的中间数据供管理员核查。此保护不覆盖磁盘损坏、断电持久性或外部程序持有文件描述符持续写入。

主站发起带会话的 GET /disk 和 GET /editing，必须同时命中当前连接的种类和 ID。前者返回空值或变化标记、缺失状态及已另存副本的公开信息。后者读取当前编辑器已写出的文件供下载。GET /download 仍面向指定文件的持久版本及原件。载入时以编辑器确认“已保存”为准，超时、另有修改、连接变化或写作进行中均不自动切换。升级期间先让用户保存并退出，备份私有数据，部署同批引擎和 Web 插件后再开放入口。桌面包可独立安装。

### DSH 技能权限与共用实现

双端沿用 officeSkills、discoverOffice 和 routeOffice。统一服务端请求分发，宿主提供当前员工可访问的 skills 注册表和插件配置。Web 运行时不得从浏览器提交配置，也不自行扫描 Linux 主目录。单人隔离服务仍只面向一个员工。如宿主无法提供员工范围的技能库，应在宿主上收窄可见项或按编辑器将 shared 设为空数组。独立文件服务无宿主技能，仅保留内置目录。

在 DSH 的 zx-office 配置中，skills 下按 docs、sheets、slides 管理。bundled 控制内置项，shared 限制手动库项，未指定时按宿主 userInvocable。自动调用还要求 modelInvocable 和 automaticShared 显式列名。停用名单由共用面板按编辑器保存在当前浏览器，不承诺与另一台电脑同步。每次读取正文重新向宿主核验，响应不携带宿主路径或技能附属文件。已有内置模板规则仅交给指定模板流程。

Web 的 POST /skills 由主站发起，要求当前会话、已打开的编辑器种类和文件 ID 一致。超时、断开或撤权时不返回请求结果。主站和服务端应成对升级。验收用本机 DSH 真实注册表加合成技能，验证菜单、手选、停用恢复、自动发现、越权、撤销及无服务回退。禁止读取真实个人技能或向外部模型提交技能库。

在 Windows 开发机用 node scripts/native-test.mjs --host-skills 定位桌面技能问题。执行 npm.cmd run verify:dual -- --office 时，分别从两端 DSH 源码加载对应版本的 Cordis 和 SkillRegistry，注册同一组合成条目。在两个实际面板中比较同轮返回的条目名称、顺序、说明、模板绑定、停用与可用状态，使用本地摘要完成核对。无需从桌面向服务器复制技能文件。在线模型专项与技能库测试分别运行。

正式接入时由宿主把已核准的员工技能提供给 skills 服务。智询网页的输入框读取 skill/available，个人和集团目录也分别使用 skill/list 与 resource/list。插件不把浏览器提交的目录当成服务端授权，不采集登录凭据，不从其他工作台取技能。配置生产服务时需要实测停用及撤销在主站和 Linux 两端生效，当前仅证明 DSH 注册表与插件的接口。
