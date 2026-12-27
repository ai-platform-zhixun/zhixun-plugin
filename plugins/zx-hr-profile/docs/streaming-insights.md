# P15 人力画像流式问答与数据图

## 1.0.11 · 洞察页输入框

[智询洞察](insight-page.md)标题与画像会话复用工作台标识，内容宽度达到 1040 像素时直接显示对话栏。收起后可从标题行重新打开，汇报时暂时隐藏。页尾推荐问题和输入框共用当前对象的对话记录。执行 executive-check.mjs 验证开合、智询标识、追问、手动输入、汇报及返回，原输入控件和本地推理限制不变。

## 1.0.2 桌面演示验收

P0 整个工作台只演示。输入框和展开的计算依据均不显示“本地演示”。保留对象名称、依据、日期和发送控制，不留空标签。移除标签后，洞察原生与回退输入框的发送按钮均靠右，右边距不超过 24 像素。无需配置，无切换入口。沿用本地概览、九维追问、洞察预设与证据。支持原生输入、展开本地依据、分段显示、停止和新建会话。未命中规则时明确范围。按对象重建会话，切换后旧答案不得写入。无模型调用或用量数字。旧宿主仍可使用普通输入框。

插件 apply 固定关闭模型。即使传入 scopedChat，两个目录仍为空，生成返回 403。只在隔离测试进程通过 registerProfile 注入合成数据。以拒绝请求、界面无选择器、停止后无迟到片段、对象切换无残留和预设可复用为验收条件。先验证服务边界，再验证原生会话及综合候选包。无生产或效率结论。

### 综合候选实测

Windows RC2 综合候选 6ee0cd3f，插件运行源码 4854d9a，主分支装配 c2c67e0。执行 HR_LAYOUT=conversation-demo 的 desktop-test.mjs，原生输入、分段计算、停止、清空、回答中从组织切换员工再提问、返回主会话通过。工作台未发出生成请求，无模型选择或用量。此补充只更新脚本和验收记录。

## 常规画像问答 · 仅隔离测试

组织或员工画像的使用者一次提交统计问题，能在当前对象下展开思考、查看增量正文、中止回复、复制结果和打开用量明细。P0 沿用主界面同一套消息渲染和计量。计时从提交到首次正文和结束，记录更新次数、答复完整性、重试和跨对象残留，不承诺性能收益。明确要求人员状态占比时从当前数据计算人数和占比，模型提供解释。九维追问和独立洞察维持本地演示。

桌面提供 AssistantMarkdown、ReasoningRow、TurnUsagePanel 和 token-meter。业务插件只提供当前对象的经过校验的文本、可公开分析摘要及各次调用的末次用量，禁止传出原始推理块和工具参数。无可靠用量不展示合计。保留对象重建、取消、清空和旧宿主回退。仅测试进程可显式注入受限读取器。不得借此打开主会话、文件、通用工具、制表或语义模型。模型出错可重新生成，数据不匹配则终止。

先用失败用例覆盖事件丢失、缓存、重试、占比和权限，再接通原生渲染、模型桥及统计结果，最后隔离运行同题 MiMo 与无模型回归。测试只允许合成输入。

### 复验方法

按 F315、H092 配套 RC2，先构建 token-meter 与 ui-chat，再装配 K199。H089/H090 沿用 POST 路由，普通目录仍为空。画像专用目录请求带 scope=portrait，生成只接受 application/x-ndjson，禁止 audience。配置未启用时生成返回 403。src/index.ts 的 registerProfile 并发上限为三，155 秒超时，断开、切换、卸载会中止。src/generation.ts 只允许当前对象的 P1 simulation 统计，真实思考事件触发阶段提示，模型公开的 basis 提供统计依据。src/stream.ts 清除未声明用量字段。src/Organization.tsx 保存当前轮结果，通过 PortraitConversation.tsx 交给宿主。原始推理、工具和其他对象历史不进入流。每个尝试取末次计量，由桌面 token-meter 合并。缺少组件时保留插件输入与消息。

在下文原生模拟检查同一环境中使用 Node 24，先执行 npm.cmd run typecheck 和 npm.cmd test。真实测试另设 HR_CHECKOUT 为桌面仓路径，HR_EVIDENCE 为独立的本地验收目录，保留 HR_CHAT_FIXTURE。仅在已获授权且已配置开发凭据的临时 PowerShell 会话中设置 HR_LIVE=1 后运行 node scripts/portrait-electron.mjs，结束清除 HR_LIVE。scripts/conversation-live.mjs 给模型固定的十人合成数据并验证 80%、20%、已完成分析、思考、增量、用量和停止。测试宿主使用同一注册函数注入合成数据源。离线运行时移除 HR_LIVE，分别保留和移除 HR_CHAT_FIXTURE 各测一次。模拟重试、换对象、暗色窄窗和独立回退与真实模型分开记录。

Windows 本轮实测 184 项插件测试通过。MiMo-V2.6-Flash 真实同题由过程栏展开已完成分析和思考，收到正文 26 次，界面观察到 21 次变化，显示用量 1,518，另起一轮停止成功。模拟及回退均通过。对应桌面 F315/H092 实现在 RC2 的 ScopedTurn.tsx、TurnProcessNodeView.tsx、ProcessHeader.tsx 和 token-meter。配套提交及证据查桌面 portrait-chat.zh.md。正式程序和生产环境待验收。

## 1.0.0 本地文件版 · 常规画像对话需求评审（前一轮）

员工在组织或员工画像内追问时，希望单次输入就能阅读主会话同款消息。P0 为原生编辑器、用户气泡、正文、停止和对象隔离。可展开的思考、时间、复制和用量只呈现本轮实际收到的字段。无思考时不出现空行。普通本地结果直接展示，专业解读继续完整校验。九维演示和独立洞察不变。

本轮只用合成流测试。正式接口 models 必须返回空数组，generate 仍为 403。禁止接入主会话历史、文件和通用工具。输入法确认不发送，空白不可发，停止保留已收到内容，重试清除旧思考，换对象和新建不串话。验收观察一次发送、增量更新、零真实调用和零跨对象残留，未评估效率收益。

### 设计与实施顺序

F315、H092 通过根作用域工厂复用桌面聊天组件，编辑器独立保存草稿。K199 持有对象、快捷问题和依据，画像接口继续沿用 H089/H090 的本地限制。先验证协议及禁用边界，再接入编辑和消息，最后在隔离 Electron 中检查模拟流、停止和回退。旧宿主缺少工厂时保留插件输入和消息。以下模型调用记录只适用于历史版本。

### 复验

Windows、Node 24、RC2 和插件 1.0.0 源码。先接入桌面 P15 的 F315/H092 工厂，再装配 K199。未更新安装包。运行 `npm.cmd run typecheck` 和 `npm.cmd test`，176 项通过。接口禁用由 tests/local-data.test.mjs 独立检查。Windows 本机已有离线依赖及本地快照时，在插件目录执行以下命令。

```powershell
$desktop = (Resolve-Path ../../../zhixun-desktop).Path
$env:HR_ELECTRON = Join-Path $desktop 'apps/desktop/node_modules/electron/dist/electron.exe'
$env:HR_LAYOUT = 'conversation'
$env:ZHIXUN_HR_PYTHON = (Resolve-Path data/python/Scripts/python.exe).Path
$env:HR_CHAT_FIXTURE = Join-Path $desktop 'packages/client/ui-chat/tests/scoped-electron.mjs'
try {
  node scripts/portrait-electron.mjs
  if ($LASTEXITCODE) { throw 'Native conversation check failed' }
} finally {
  Remove-Item Env:HR_CHAT_FIXTURE -ErrorAction SilentlyContinue
}
node scripts/portrait-electron.mjs
```

两次均通过。脚本在浏览器测试层提供合成目录和 NDJSON，分别检查桌面源组件与独立回退。原生路径展开思考、检查正文两次更新和 105 个模拟 token，测试停止、失败重试、回底、新建清草稿和切换员工。测试适配器不进入插件包。未验证正式打包、Web 或 Linux。

## 0.1.40 · 画像专用会话

组织和员工画像各保留一个会话框，继续按当前画像、选卡、视角和提问胶囊操作。宿主提供 conversation.scoped 时使用主会话的输入卡片、按钮图形和嵌入式布局。旧宿主或单独运行时使用插件内的输入框。两条路径共用同一份草稿、当前模型和消息，均不打开普通会话、不接入附件和通用工具。看板模式仍无对话。模型身份按实际目录选择在本地回答。超出范围时引导回到画像，缺少可用指标不再触发无效重试。

短对话底部对齐。Enter 发送，Shift+Enter 换行，输入法确认不发送。一般分析按 NDJSON 增量展示，专业评价通过完整校验后展示。上翻暂停跟随，点击向下箭头回到新消息。停止中止请求，保留已显示内容和停止标记。每个挂载范围最多保留 40 轮展示记录，重复提问保留两轮，失败重试替换当前轮。业务追问沿用画布和选中图表，显示历史不作为原文传给模型。切换对象重建会话，卸载时终止请求并移除监听。

Node 24 下执行 npm.cmd run typecheck 和 npm.cmd test。使用已有 Electron，设置 HR_ELECTRON 为可执行文件路径、HR_LAYOUT 为 conversation，执行 node scripts/portrait-electron.mjs。模拟目录和流检查模型身份、连续两次增量、停止、上翻、回到底部、清空、胶囊。真实宿主还需断言 data-scoped-conversation 唯一、默认模型保持，以及真实分片到达。参见桌面台账 P15、F315、K199、H092 及 portrait-chat.zh.md。

## 需求评审

用户打开组织或员工画像，选择模型，问当前范围的人力指标。P0 每轮数据问答重新读取已授权的 WeKnora 人力统计服务并校验范围、版本和对象。模型只接收已允许的意图词、字段和统计证据。先看到查询状态和可核实的图表，智询按真实模型分片显示回答。停止、切换、重试、失联、无依据的数字或引用均不能把未校验的回答应用到画布。传统看板、本地换图、离线统计不发起推理。不改生产权限、宿主默认模型和数据版本。

## 设计评审

采用上下文洞察的原生色板、13 像素正文、紧凑工具、细边框与小间隔。智询负责逐步回答，画布优先显示数据，结论、建议与来源可查看。九维保持原导航与主题。业务层用原有只读统计及分母规则，执行层先校验模型规划并复算后发送图表，再从正文分片提取文字。治理层限制暴露内容，终态继续校验引用、数字和版本。放弃定时逐字重播和向模型开放任意数据库查询。

## 计划及验收

先测试跨分片中文、转义、数字拦截、重试重置、提前断流、并发释放及取消。再接通宿主流、分离状态与可应用结果，更新图表与密度。通过独立 Electron 和 Windows RC2 综合客户端核对深浅主题、窄窗、同一请求结束前的多次正文变化、换图与撤销。无可用模型保留数据页，错误可重试。保留 0.1.22 回退版本。

## 0.1.23 实现及复验

- 打开组织画像，进入工时投入，选择宿主模型。输入“按日比较工时与均值之差，用折线图”。在查数、规划结束后先显示只读图，生成期间可停止。完成后对照来源、换图并应用，撤销应还原原画布。传统看板不发起模型调用。
- 数据使用本机 WeKnora 人力统计 MCP 与只读视图，沿用 017 适配器，限制为 P1-20261219.1 拟真快照。通用知识库文档检索、生产库和跨用户权限不在此次验证范围。原问、姓名和人事文本留本机，模型只接收许可意图词、标准类别和计算证据。
- 生成接口通过 Accept 协商 application/x-ndjson，保留旧 JSON。按模型 text-delta 提取标题、分析与建议，隐藏结构字段、推理过程及未完成的数字。无增量的模型只显示最终结果。图表先按本机数据复算，完整回答通过数值及引用校验方可应用。并发上限 3，最长 155 秒，停止和对象切换取消请求。
- 运行环境为 Windows 桌面 RC2、Node 24.22.2，沿用锁文件及现有 Electron 依赖。执行 `npm.cmd run typecheck`、`npm.cmd test`、`node scripts/verify-evidence.mjs`、`npm.cmd run pack:release`，本轮类型、62 个测试及组织四维、员工五维共 27 组证据核对通过。
- 在隔离拟真验收环境指定 HR_CHECKOUT 为桌面仓目录，HR_ELECTRON 为其 apps/desktop/node_modules/electron/dist/electron.exe，HR_EVIDENCE 为独立记录目录。设置 HR_LIVE=1 与 HR_STREAM=1 后执行 `node scripts/portrait-electron.mjs`。独立 Electron 实测 MiMo-V2.6-Flash，同轮先看到计算图表，回答节点有 14 次非重复更新，停止下一轮后已应用的图表保留。此次数随模型响应变化。另在无上述开关和 HR_REGRESSION=1 下分别核对主题、窄窗、组织四维、六种工时状态和范围隔离。
- 桌面整机脚本 `scripts/desktop-test.mjs` 在 HR_LIVE=1 时观察查数状态、生成中的图表和正文节点，按每日明细独立复算前三项，验证换图、应用与撤销。整机结论按桌面台账 portrait-023 记录。未发布。
