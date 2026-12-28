# zx-office 文档工作台

智询桌面 RC2 的 A02 / A04 / P01 从侧栏「文档工作台」直达 `zx-office`。主聊天保留智询欢迎语并移除五个办公快捷按钮。文档工作台仍用一个主面板切换办公首页、文字、表格和演示。桌面验收脚本兼容历史包的抽屉，并核对新入口的收起和返回。Web 和文件权限沿用原规则。

核对自动收起时从主聊天或其他工作台进入。已在文档工作台时手动展开左栏，当前入口按选中态显示，文字页及已打开内容应保持不变。

[公共源码、双包构建和单用户 Web 验收边界](docs/architecture/SHARED-PACKAGES.md) · 本轮状态优先于下文早期路径和分阶段记录。

候选与集成验收成功并退出后执行[测试安装包保留规则](../../docs/pilot-installer-retention.md)。已发布包验收不触发淘汰。需长期复测的样本可在安装包旁放置 `.keep`。

在公共插件工程的 plugins/zx-office 目录使用 npm.cmd run pack:all 同时生成桌面插件、Web 插件和配套 Linux 引擎。用 npm.cmd run verify:dual -- --office 验收。Web 编辑服务器上的工作副本，保存遇到外部改稿时另存一份。重新载入前请核对副本。上传源文件的后续改动不能从浏览器自动检测。

桌面版供员工在本机独立处理 Word、Excel 和 PPT 文件。每个编辑器一次处理一份目标文件。写作附件用于生成和核对，原件只读。选择附件不启动推理，不创建资料库。保存、另存、撤销、修订和异常恢复由本地编辑器负责。文件如何流转由员工决定，使用工作台无需其他人参与或配置网络目录。

Windows x64 文档工作台。版本见 [package.json](package.json)。文字欢迎页提供技术架构委员会会议纪要及开源引入评估报告两份内置 Word 母版。个人模板、收藏和最近文件由本机记录提供。抽屉保留一个「文档工作台」，内部按办公首页、文字、表格、演示导航。通过「管理工作台」置顶或排序整个工作台。新建、打开、最近、收藏、搜索和文件夹筛选共用原文件目录。

「文字 → 模板中心 → 技术评估」中选择「技术管理委员-开源引入模板」，先看到整张封皮，可翻页核对修订记录、目录、正文和附录，再点「使用模板」。也可从「常用 → 开源引入」直接新建。每次创建独立的未保存副本。用实际材料替换【】中的提示，按需增删表格，定稿时在 Word 中更新目录并核对页码。两种模板共用原生对话、附件和撤销，业务规则按模板匹配。

开源评估采用 A4 纵向封面，项目名与报告名居中，修订记录和目录各占一页。正文使用仿宋、数字章节编号和灰底表头。空白母版共九页，填写后按内容自然分页。中性母版位于 `src/templates/open-source-review/template.docx`。更新后用 `./scripts/minutes-preview.ps1 -Python python -OpenSource` 重绘预览，构建时校验母版与预览的摘要。单位版只在本机将脱敏后的授权母版放到 `.evidence/open-source-review.docx`，使用相同的预览命令并追加 `-Local`。在构建 docs 引擎前将核对过的母版 SHA-256 设置为 `ZX_REVIEW_LOCAL_SHA256`。母版和九页预览遵循同一摘要，更新母版后需重建引擎。带标识的 DOCX、图片及离线包仅限受控环境。使用 `node scripts/home-test.mjs --open-source-review` 验证两处模板入口、表格编辑、另存重开及新副本。桌面验收用 `node scripts/desktop-test.mjs --skip-key --homes --drawer --word-home --open-source-review`。

「文字」打开 Word 工作台。常用模板直接创建可编辑草稿，模板中心先预览，确认使用后才创建。技委会纪要从内置的原生 DOCX 副本新建，保留套红版式，在对话中起草、补充会务或询问缺项。继续编辑优先恢复当前 Word 文档，其次打开最近记录。文件时间来自本地最近访问记录，旧记录可能没有时间。个人模板保存在当前客户端本机配置中，正文支持纯文本和标题。仅进入编辑器后显示智询助手。运行 `node scripts/home-test.mjs --tasks --word-home` 核对模板、收藏、最近文件和续编。

办公首页提供文字、表格、演示入口和文件管理，不显示任务输入框或发送按钮。表格从空白工作簿、最近文件或收藏开始。文字页提供文档模板，演示页提供起草示例。PPT 示例只在新演示文稿内预填要求，核对后由本人发送。首页不发送模型请求。

聊天成果卡支持 Word、Excel 和 PPT 工作副本，Markdown 可转为新的 Word 草稿。完成的助手回答可选中纯文本片段或使用整段正文，点击「转入文档工作台」后核对内容。Word 草稿保留基础标题、段落和列表，复杂 Markdown 按文本处理。表格和演示会将要求带入新文件的助手。原有 Word 成果来源会话接续规则保持不变。其他转入类型不自动复制会话。

在本目录运行 `node scripts/home-test.mjs --tasks` 检查专业入口、窄窗、主题、三种助手预填和草稿写入。另运行 `node scripts/home-test.mjs` 检查最近、收藏与未保存保护。

编辑器工具栏左侧箭头回到文档首页，首页左侧箭头返回智询。文件名、未保存标记、保存和另存为都在底部状态栏，点击文件名可使用本类型的文件操作。切换时保留各自的编辑器和会话。已打开的文件可从最近列表继续编辑，未命名文件显示在「继续编辑」。退出客户端前请分别保存。

首页读取三份本地历史，最多列出 100 份 DOCX、50 份 XLSX 和 10 份 PPTX，另列出可恢复的工作簿。原有记录没有跨类型时间信息，按各自顺序交错显示。新打开或保存的文件置顶，zx-office-order.json 只保存路径摘要的顺序。按完整路径去重，搜索和文件夹筛选都不扫描硬盘。收藏在当前桌面配置中保留。

在 Word、Excel 或 PPT 编辑器中，点击选项卡最右侧的下拉箭头，选择「标准工具栏」「紧凑工具栏」或「折叠工具栏」。每种编辑器分别记住偏好。Ctrl+F1 或点击当前选项卡可收起或恢复标准布局，Ctrl+Alt+K 切换紧凑布局。工具栏放不下时，可滚动的一侧出现渐变模糊。点右箭头查看后面的命令，点左箭头返回。工具栏完整显示或折叠时，左右箭头和模糊效果自动隐藏。

交付强制要求零互联网依赖。离线介质同时提供兼容的智询桌面版和独立插件。三套编辑器、静态资源和原生助手随插件交付。禁止运行时下载。正式环境中的员工身份和内网模型接入由智询宿主负责。插件不另行登录，模型不可用时仍可手工编辑和保存。

## Word 专业模板开发

[设计与验收目录](docs/README.md)汇总三端架构、Word 通用能力和各套模板。[多文件写作实施方案](docs/word/WORD-MATERIALS.md)说明附件限制、长材料选段和模型上下文预算。

[开源引入评估](docs/word/templates/OPEN-SOURCE-REVIEW.md)介绍材料填写、分章起草、专家审阅、原生表格写入与真实模型复验。

见 [Word 工作台专业模板开发指南](docs/word/WORD-TEMPLATE-DEVELOPMENT.md)，涵盖母版制作、材料与章节对应关系、专属技能、正文写入和验收。开源引入评估为首个完整流程示例，实际接入进度见文末。

## 同一份文档内协作

见 [Word 主笔辅助与对标取舍](docs/word/WORD-COWRITING.md)。其中标明建议的功能尚未上线。

- 点「新建 → Word 文档」打开空白 Word。直接在左侧「智询」会话输入“在当前文档起草一则周五例会通知，写明下午两点在三楼会议室开会”。确认内容在右侧正文出现，编辑后保存。
- 用合成合同手改 30 天为 45 天，先不要保存。选中 45 天，打开左下角「修订追踪」，输入“把选中的付款期限改为按自然日表述，保留原数字，请直接修改文档”。在审阅中接受或拒绝。默认是否追踪修订沿用文件与编辑器设置，关闭时 AI 直接写入。
- 选中文字后右键打开文档菜单。菜单打开期间暂时隐藏选区旁的 AI 快捷入口，按 Esc 关闭菜单并保留选区。聊天输入框仍使用系统右键菜单。
- 开启修订后，正文保留原生插入下划线、删除线和作者提示。用「审阅 → 显示标记 → 在批注框中显示修订」查看删除和格式气球。悬停、点击或用 Tab 聚焦可操作的气泡，时间位置显示「接受」「拒绝」，较窄时只显示勾、叉。气泡中标为「替换」的智询改动按“原文 → 新文”展示，气泡按钮和该气泡的右键菜单都一次处理这一对，Ctrl+Z 可一起撤销。没有可靠配对时按单条处理。点击气泡可定位正文，点击正文删除标记或已配对的新文字可联动气泡。遇到多个修订共用一个位置等无法唯一定位的情况，请在审阅窗格逐条核对。纯插入不生成气球。用「审阅 → 审阅窗格」查看逐条修订、分类统计和作者图例。左侧保留独立对话。
- 审阅窗格里，同一轮智询的正文插入和删除可折叠。展开一轮可定位首处修改，点击单条可滚动至原文并临时高亮。气球模式下，删除标记和对应气球一同高亮。按 Esc 清除高亮。悬停或通过键盘聚焦后可单独接受或拒绝。「接受本轮」「拒绝本轮」只处理该轮仍待审的文字。重叠修订或带批注的内容逐条核对。工具栏仍可按作者、选区、显示范围或全文处理。
- 「简单标记」精简正文标记，点击正文页边红线返回「所有标记」。关闭修订追踪后，已有修订仍待处理。轮次信息只保留在本机，未加密文档保存后按路径和文件摘要找回分组。外部修改、其他设备或无轮次记录的旧文档按原生修订范围显示。
- 分段同写时，可让智询在文末续写，自己修改前面的原文。长文写作按完整内容块显示。修改正在生成的草稿时，本轮停写并保留当前正文。整篇改写期间编辑原文也会停写，未经手改的临时草稿会撤掉。检查正文后手动保存，继续时请指定起点。发生并发修改时不提供整篇回滚或一键重放。
- 单次模型请求连续 45 秒无正文或工具进展，或总计达到 180 秒时中止。长文写作遇到空结果、网络中断或格式异常且没有有效内容块时，最多自动重试一次。已有完整内容块时，停止或断流可选「采用」或「放弃」。尚未闭合的末段和识别出的工具标记不会写入。采用后检查末段再续写。不会自动合并冲突内容。
- 使用功能区左侧的返回箭头回到统一首页。回主界面时保留同一编辑器。每种类型各保留一份活动文件，换文件或退出前先保存。Word 区分同名文件、另存的副本和原文件。外部程序替换文件或改写内容导致身份无法确认时，仍可从智询主聊查找原会话。
- 点击发送键旁的模型名，再点「模型」，可像智询主聊一样切换模型。未指定时使用智询默认模型。模型目录和默认选择来自宿主；智询桌面提供受管目录时沿用其范围，普通 DSH 宿主使用自身模型目录、默认模型和推理档位。Word 的选择仅用于当前会话，首次发送前暂存于当前文档。Excel 和 PPT 分别在各自编辑器中临时选用，跨文件沿用至插件退出。切换不会创建会话、修改智询默认值或影响其他编辑器。编辑器不接收密钥。MCP 保持关闭。
- Word、Excel、PPT 工作台会话默认不出现在主聊列表。点「搜索会话」，输入文件名或对话关键词，点结果可在对应编辑器中继续。Word 按会话定位，Excel 与 PPT 按文件恢复各自的原生对话。普通聊天中的来源会话仍留在主聊。未保存的文件请先保存再关闭，原文件已移走或失效时请在工作台重新打开。

## 单文档和保存

- Word 工作台只保留一份当前文档。新建、打开和最近文件都复用同一编辑器。文档未保存时先保存或另存为。返回首页和主会话会保留编辑器。视图中的「拆分」只查看同一份文档的不同位置。已移除新建标签、切换标签、邮件合并和 AI 在另一个标签中创建文件的工具。
- v0.3.5 停用版本历史、自动历史草稿、AI 修改前快照和手动版本。旧记录保留在原配置目录，没有清空。修订分组和改名会话仍用 zx-versions.sqlite 中的独立表。支持撤销。已命名文件继续使用编辑器的原生异常恢复机制，新建未命名文档请及时保存。磁盘原件被其他程序修改、移动或删除时，另存为新文件。
- 「视图 → 标尺」跟随正文纸张。修订和批注并列时按实际合计栏宽校正，关闭气泡时取消偏移。

## 本机通信与比较

v0.3.6 使用独立主进程和本机模型桥。模型由智询宿主选择，模型配置缺失时直接报错。Word 和 Excel 关闭独立搜索、云媒体、账号和外部链接。文档内书签、交叉引用、本地图片和剪贴板位图仍可使用。引用菜单移除 Zotero 集成，既有文档中的引用数据保留。旧配置和聊天数据不清空。网络约束覆盖工作台页面、共享 Electron 中的 Chromium 请求及 Node 常规请求。宿主模型流量按智询配置执行，系统或原生程序不在此约束范围内。

在「审阅 → 比较」选择一份未加密 DOCX。以当前正文为左侧基准，所选文件为对照，按段落列出文字差异。比较包含未保存的正文，不对比样式，不替换当前文件，不授予对照文件写权限。结果为比较时的快照。

## PPT

在首页「新建」中选择 PPT 演示文稿，使用橙色 P 图标。切换文件前先保存正文和备注，返回智询后再进入保留当前页。智询使用宿主默认模型，按文件保存对话。生成页面优先使用原生文字与形状，关闭独立搜索、外部下载和云媒体。重要原件先另存为，确认新增页面后再保存。

从插件目录运行 `node scripts/native-test.mjs --slides` 检查模拟追加、备注、另存和重开。桌面使用 `node scripts/desktop-test.mjs --slides --live` 验证真实模型，发布后增加 `--published`。退出 PowerPoint 后，用 `pwsh -NoProfile -File scripts/powerpoint-test.ps1 -Sample $sample` 检查兼容性，变量 `$sample` 为验收日志输出的合成 PPTX 文件名。

## Excel

在首页「新建」中选择 Excel 工作簿，使用绿色 X 图标，直接进入 KnowWork 原生 Sheets。选中连续单元格后核对底部状态栏显示的范围，再向智询描述要修改的订单号和字段。工作簿和 Word 各有自己的编辑器及会话。生成期间手动改表会拦截后续自动写入，已完成的修改请核对后再保存。处理重要原件先另存一份。最近列表仅记录本地 XLSX 路径，未命名工作簿的恢复依赖原生恢复副本写入完成。

v0.3.1 可用框选的销售明细生成跨表汇总和原生图表。选中含表头的数据，给智询发送「在新表按区域用 SUMIFS 汇总已完成的销售额，再用汇总结果做柱形图」。工具读取数据时优先使用发送时选中的工作表。选区旁显示表名，生成中切换标签仍显示本轮操作的来源。重试失败请求需保留当时的工作表和框选范围。生成的新工作表和图表在原工作簿内，切到新表即可查看。保存前核对金额和公式。图表源范围遵循原版最多 2000 个单元格的限制，建议先汇总大表。

src/sheets.tsx 管理工作台底部状态栏和文件操作。scripts/sheets.mjs 将 src/sheets-editor.ts、src/sheets-main.ts 接入原生选区、编辑日志、文件选择和保存流程。scripts/sheets-engine.ps1 在本机用 stable MSVC Rust、Visual Studio C++ Build Tools 和两个 Cargo.lock 构建 XLSX 引擎及 Windows 剪贴板助手。默认离线使用 runtime/sheets-vendor 或本机 Cargo 缓存。先运行 npm.cmd run native:sheets 再打包。源码备份不包含原版工程、运行时和编译缓存。

## 工作台聊天记录

查阅[三端会话与模型规则](docs/architecture/CONVERSATIONS.md)、[Excel 与 PPT 的编辑及恢复](docs/architecture/SHEETS-AND-SLIDES.md)和[候选包验收范围](docs/verification/OFFICE-CONVERSATIONS.md)。源码版本、已验候选和员工实际安装版本分别核对。

Word 首次使用时由宿主登记固定的文档工作区。新会话归入该工作区，前台主聊切换不改变归属。助手仅列当前文件有权访问的会话，不显示工作区选择。成果卡「用 Word 打开」沿用来源会话并编辑工作副本。原有文件预览仍然可用。打开文件不会创建聊天。本地重开自动恢复上次查看的会话。若尚无选择记录或原会话已失效，恢复最近可用的一条。点击助手标题栏时钟图标查看本文历史，勾选表示当前会话，按 Esc 或点击正文关闭。原生「新对话」图标打开空白对话，首次发送才创建独立会话。仅点击图标不会丢失上次的选择。旧会话继续写回原工作区，归档或移除的会话不再供 Word 选择。

Word 使用卷、文件标识、创建时间和文件摘要识别文件。原生保存确认成功后延续身份。未命名文档使用临时标识，首次保存时绑定。另存到不同位置后独立使用。桌面配置目录内的 `zx-office/word-preview/word-links.sqlite` 保存工作区、文件、会话和消息定位信息。正文、摘要和指令保留在智询原会话中。侧栏每次显示 200 条可见文本消息，点「查看更早消息」在当前编辑器中继续回看。MCP 保持关闭。

在原会话中直接继续提问。「本文历史」用于回看和切换会话。对话变长后，不必确认摘要或新建会话，系统也不会自动换会话。主动点「新对话」则从空白开始。

每次发给模型前，Word 按模型容量、当前编辑内容、工具和输出预留估算可用历史空间。能放下时保留完整问答。超出时优先保留最近的完整问答，从更早部分自动摘取最初目标、后续要求和限制，按原顺序附在本轮请求中。助手建议单独标明待核对。摘录只在本次请求使用，不回写聊天、不更改原始记录、不额外调用模型。旧版已确认摘要仍按原会话读取。自动摘录可能遗漏细节，涉及金额或保存状态时请核对原文和回执。记忆管理 Lite 仅提供当前宿主的个人偏好。工作区记忆、档案正文和旧版本地记录不参与提取。

旧版本地记录保留在 `zx-office/word-preview/projects/`。本文历史只显示当前文件关联的智询会话，不查询旧日志，不导入模型。Excel 和 PPT 仍使用各自记录。

### Word 思维导图

生成后，点击聊天中的导图或「放大与编辑」。节点较多时卡片显示主分支概览。大图支持滚轮缩放、拖动空白处平移和适应窗口。点选节点后在底部改字，按回车或「应用」，也可以添加子节点、删除分支、撤销、折叠和追问。有引用的节点可定位原文。

「另存为」支持 XMind（.xmind）和 FreeMind（.mm）节点树，以及 SVG 和 PNG 图片。关闭文件或切换会话前请另存导图源文件。当前聊天中的编辑不会写入会话历史。「插入文档」将完整内容按 3 倍像素绘成图片，按需分段，可一次撤销。折叠只影响查看。已经插入的图片不会跟随后续修改自动更新。

## 开发和测试

插件使用 engine 和 third-party 作为源码输入，入口见 [独立构建](docs/architecture/OFFICE-INDEPENDENT.md)。联测工具可单独定位宿主和合成样本。最近文件排序与会话回访共用文件目录模块，历史会话和成果副本分别签发一次性打开凭据。用 `node --test tests/catalog.test.mjs tests/conversation-history.test.mjs` 验证排序、归属与两类凭据隔离。

Node 24.22.2。独立双包构建使用插件内核 c5fe480、离线缓存和受控模板。以下仅适用于整合桌面客户端和预装包验收，需要 Electron 43.8.10、Windows 离线打包缓存与匹配的 primary-runtime。整合前在技能管理器目录运行 `npm.cmd run build:office`，准备好工作台、侧栏和市场的当前发布包。设置 DSH_DESKTOP_PACKAGE_CACHE_DIR 和 DSH_DESKTOP_PILOT_PRIMARY_RUNTIME_DIR 指向本机缓存和运行时。开发机保留上述离线构建输入。员工端只需兼容的智询桌面版。无需重新安装依赖。

运行 `npm.cmd run pack:offline` 生成独立插件。插件包含三种编辑器、Web 预加载文件、XLSX 引擎和剪贴板助手，复用兼容桌面版的 Electron。常规整合预览核对预装清单中的办公插件及开发基线。未纳入预装的候选包使用对应的隔离构建清单，核对兼容宿主、版本和摘要后单独验收。仅替换页面预览资源无法更新已打包的客户端。用 `node scripts/native-test.mjs --turn --review-focus` 验证人机同写、修订定位、气泡替换及撤销，用 `node scripts/native-test.mjs --markup-pages` 验证分页、单条删除和格式修订。所有预览窗口退出后可用 `node scripts/desktop-test.mjs --published --turn --review-focus` 在独立数据目录验收桌面版。

在本地 DSH Web 宿主调试时，宿主通过 `DSH_OFFICE_ELECTRON` 给出兼容的 Electron 可执行文件，`ZX_OFFICE_PYTHON` 可覆盖 KnowWork 文稿校验解释器路径；两者不设置时沿用打包桌面和运行时的默认路径。Web 页面用品牌图随客户端打包，首页不读取宿主根路径的 `/icon.png`。正式桌面仍使用 `DSH_OFFICE_ENGINE=1` 启动自身引擎。

### PPT 从空白文稿生成

`scripts/canvas-draft.mjs` 从插件内 third-party/genoffice 固定版本 fa5b3a04aaaa15781f5ec38645cbbb2f7bb7490f 读取逐页调度、草稿画布与缩略图。本地 engine 保留编辑会话、按顺序写入、失败页重试和撤销。首个页面请求收到非心跳响应后才启动第二个任务，同时最多生成两页。已完成的连续页面立即写入，后页先完成时等待前页。新建空白文稿时，画布先展示输入中可提取的标题与专题，再按流式返回顺序显示最近六个完整页标题。第一张可绘制草稿接替预览，只有正式写入才改变文稿。取消、失败或关闭时清除预览。

经营类新建请求按技能目录和手动选择使用「经营复盘」。规划后与成稿后分别对照本次原始输入进行事实核对。大纲仅应用能匹配原文且保留带单位数值的修改。成稿读取原生文本与表格，建议和待核项进入会话，不直接重写已编辑的页面。事实核对独立于布局检查。核对输入超过 28000 字符、无可用文本、模型失败或意见无法定位时提示人工复核。该检查不证明材料本身真实，也不覆盖图片中的文字。

在隔离验收命令后加 `--canvas-trace`，记录合成样本的画布变化、首份可见草稿、写入顺序与对应的原生页面规格。trace.jsonl 中 timing.send 为回车事件时间戳，input、title、draft 分别为输入预览、首个完整模型页标题、原生草稿首次在动画帧具有可见尺寸的相对毫秒数。landings 记录写入回调时间，reviews 只记录核对状态和计数。验收记录位于 `.evidence` 的同名 `.pptx.canvas` 子目录。实际画面按变化采样，静止时每 30 秒留一帧。最终文件仍由客户端另存。用 KnowWork 的 `validate.py` 检查整稿，再用 PowerPoint 打开和导出逐页复核。

新建演示文稿沿用本地 engine 的 `generate_deck`、大纲规划、单页生成、按序写入和生成后布局检查。停止时保留已经写入的页面。现有文稿、附件、选区和追加页面仍经过原生助手。默认「智能选择」根据需求选择风格，也可指定风格或选择本地 PPTX、POTX。

集团标准模式和本地参考模板用原生 `extractLayoutSkeleton` 提取标题、背景、装饰和标识所在区域。版式约束不等同于逐页复制原稿或嵌入标识。集团标准与集团自由排版复用集团视觉 Skill。自由设计由模型制定风格。模型接收用户需求、通用样式和几何约束，模板原件和标识留在本地。

插件从 src/templates/group-report/template.potx 读取已核验资源。可用 `ZX_OFFICE_GROUP_TEMPLATE` 指定同一哈希的文件。所需工具已收录在 third-party/knowwork，来源 9a8ccef。每页进入编辑器前使用桌面版内置 Python 和 KnowWork 原版 `validate.py` 检查 OOXML 结构。结构检查不判断事实或视觉质量。模型连接禁用图片上传，原生布局检查使用几何信息。

在本机离线依赖与运行时就绪后，执行 `npm.cmd run engine -- slides`、`npm.cmd run pack:offline`、`npm.cmd test`。用 `node scripts/native-test.mjs --slides --group` 核对模板提取、原生写入和另存。追加 `--brand`、`--free` 或 `--reference=文件路径` 验证相应分支。用 `node scripts/native-test.mjs --slides --progress` 核对会话进度、停止与失败。隔离版真实模型验收使用 `node scripts/desktop-test.mjs --integrated --deck --group --live --pages=10`，再用 PowerPoint 逐页验证可编辑性和排版。

### 文档助手技能和集团汇报

在隔离编辑器运行 `node scripts/native-test.mjs --skills --demand`。追加 `--sheets` 或 `--slides` 分别验证 Excel、PPT。测试替代模型并保留真实工具调用链，检查第一轮只有目录、第二轮才有选中的正文，正文不进入工具结果或历史消息。

0.18.0 起，Word、Excel、PPT 助手的加号可以选择随插件提供的专用技能，也可以选择当前用户技能库中已启用、允许手动调用的技能。点「配置此助手的技能」可分别显示或隐藏，勾选状态保存在本机当前用户的助手设置。关闭显示不会卸载技能。仅在发送时读取被选中的正文，失效后请重新选择。技能按文字指令使用，不会自动执行附件脚本。

默认直接发送任务，助手先读取已启用的技能名称和用途。普通会话可通过 load_office_skill 按需读取正文。长篇集团汇报在大纲中同时选技，短稿可以先请求所需技能。每轮自动选择零至三项，读取时重新检查权限。用户要求和原始材料优先。手动指定技能时仅使用指定项，输入“不要使用技能”可跳过本次匹配。无匹配或返回无效编号时照常处理原任务。内置技能随插件安装，市场或个人技能默认只能手动使用。管理员可用每个助手的 automaticShared 名称列表单独允许自动使用满足 shared 范围且同时允许用户和模型调用的共享技能。自动匹配限前 32 个可用候选，每项正文不超过 6000 字符。

插件开发者在 `src/office-skills.ts` 的 bundled 中定义随包技能，由版本化的办公插件负责交付和移除。插件配置的 skills 可为 docs、sheets、slides 各自提供 bundled 和 shared 名称白名单。省略时允许该助手的所有内置技能和用户可手动调用的共享技能。空数组关闭相应来源。下面的配置只修改 PPT 助手，允许一项内置规则和一项已经独立安装的共享规则。

```yaml
config:
  skills:
    slides:
      bundled: [集团汇报选版]
      shared: [zx-report-layout]
```

27 种版式含 12 种基础版式、15 种扩展版式。长稿先整体规划再分批撰写。要求按行逐项制作的结构化资料可在本地绑定原始数据，模型输出解读。明确使用自由设计或编辑已有文稿时沿用原助手。生成图表时同时重建图表缓存和独立工作簿。图外结论为独立文本框，人工改数后需复核。

在本地依赖与运行时就绪后运行 `npm.cmd test`，再分别执行 `node scripts/native-test.mjs --skills`、追加 `--slides` 和追加 `--sheets`。候选包尚未进入正式预装清单时，在 `npm.cmd run pack:offline` 后运行 `node scripts/candidate.mjs` 再执行 package.ps1。安装包用 `node scripts/desktop-test.mjs --live --deck --group --pages=10` 验收，另两组页数为 20 和 35。追加 `--skills` 在隔离配置检查技能库条目并附加插件内置选版规则。仅限获准的开发验收环境。

v0.14.1 起，演示文稿助手在输入框上方显示当前阶段、累计用时、逐页请求和最近有效活动。进度卡默认展开，写入数量以编辑器确认结果为准。等待问卷回答时暂停累计计时。大纲失败保留原因，已完成的页面由用户另存。

PPT 模型桥逐请求检测 180 秒的静默期，收到有效的正文、推理增量或工具参数时重新计时。编辑器另有 240 秒静默保护。连接心跳不延长等待，其他页面的输出不会刷新本页计时。服务端中止和上游限制仍然有效。

在插件目录运行 `node --test tests/slides-progress.test.mjs tests/writing.test.mjs` 检查计时和取消，运行 `node scripts/native-test.mjs --slides` 检查追加与保存。通过授权的真实模型验收使用独立预览环境，按整合预览规则设置安装包目录与 SHA256 后运行 `node scripts/desktop-test.mjs --integrated --deck --live --ribbon`。该命令使用桌面验收脚本配置的 MiMo，仅限获得该模型访问许可的测试环境。四页合成样本从空白文稿发起，核对内容、原生另存、最近文件重开与历史。验收记录和样本存放在本地 `.evidence`。

完整开发与打包流程使用下列命令。

```powershell
$env:npm_config_offline='true'
$env:COREPACK_ENABLE_NETWORK='0'
npm.cmd run native:sheets
npm.cmd run engine
npm.cmd run build
npm.cmd run pack:offline
node scripts/portable-test.mjs
npm.cmd test
node scripts/native-test.mjs --sessions
node scripts/home-test.mjs
node scripts/native-test.mjs
node scripts/native-test.mjs --recovery
node scripts/native-test.mjs --context-menu
node scripts/desktop-test.mjs --published --context-menu
node scripts/native-test.mjs --composer
node scripts/native-test.mjs --sheets --composer
node scripts/native-test.mjs --turn
node scripts/native-test.mjs --offline
node scripts/native-test.mjs --single
node scripts/desktop-test.mjs --published --single --ribbon
node scripts/native-test.mjs --ribbon
node scripts/native-test.mjs --unified
node scripts/desktop-test.mjs --slides --sheets --drawer --ribbon --live
node scripts/native-test.mjs --sheets --rapid --conflict
node scripts/native-test.mjs --sheets --analysis
node scripts/native-test.mjs --sheets --analysis --immediate
node scripts/native-test.mjs --sheets --recover-book
npm.cmd run dev
pwsh -NoProfile -File scripts/package.ps1
node scripts/desktop-test.mjs --sessions --live
node scripts/desktop-test.mjs --ribbon --offline
```

工具栏复用插件内 third-party/genoffice 的 RibbonEdgeScroll、样式和动效检测，固定至 fa5b3a04aaaa15781f5ec38645cbbb2f7bb7490f。src/ribbon.css 对接当前主题和功能区高度。--ribbon 验收溢出时的箭头、渐变模糊、横向滚动和折叠。--unified 用合成文件检查三种类型的切换、未保存状态、窄窗口菜单和重启后布局保留。

scripts/engine.mjs 在构建阶段把 src/editor.ts 与 src/provider.ts 分别接入编辑器及主进程。scripts/writing.mjs 在固定版本的 DraftLanding、AiPanel、tools 和 IPC 传输中接入保护，src/writing.ts 校验长文片段。只写当前 package.json 版本的 runtime/native-brand 目录，不修改参考工程和 v0.2.1 的 runtime/native-brand。保留许可证与 NOTICE。src/index.ts 管理本地服务和进程，src/client.tsx、src/home.tsx 和 src/office.css 提供页面。构建插件到 dist、release。安装包在 apps/desktop/.desktop-build/zx-office-0.14.2/unsigned-artifacts 内，构建命令不替换默认桌面预览。

tests/preview.test.mjs 与 scripts/probe.mjs 检查来源、同页读写和过期修订。home-test.mjs 和 native-test.mjs 使用模拟的工作台宿主、真实编辑器、隔离配置和合成文档，记录在 .evidence。--recovery 只模拟模型 IPC，在真实编辑器核对冲突、重试、停止、部分采用、文档重开及历史。tests/writing.test.mjs 使用虚拟时钟验证超时和取消。预期输出 PASS。--single 检查单文档、未保存保护、停用的入口和零新增版本。--offline 验证对照文档选择、损坏恢复、未保存正文、外部功能入口、网络图片和剪贴板。真实模型验收必须经过智询桌面宿主。独立 native-test 没有宿主模型，不能用于真实调用。以下桌面命令会消耗真实模型用量，按验收需要运行。

```powershell
node scripts/desktop-test.mjs --published --live --ribbon
node scripts/desktop-test.mjs --published --turn --live
node scripts/desktop-test.mjs --live --ribbon --drawer --sheets --analysis
```

--analysis 在独立配置中创建合成工作簿，核对工作表、SUMIFS 结果和图表缓存，--immediate 会在改完明细后立刻保存。

scripts/inspect.mjs 和 scripts/dialog.ps1 仅用于独立验收桌面实例，edit 步骤会调用真实模型。对照原版.cmd 启动独立原版进行对照。scripts/reference.mjs --upstream --home 记录原版首页。

此预览尚未接入聊天附件直达和企业知识库。关闭客户端前请保存。

## v0.2.1 历史基线

2026-12-15 在隔离的 Word 编辑器中，使用真实 MiMo 做分段同写测试。第 26 秒正文已出现验收细则，键盘在第一段输入 HUMAN-，第 47 秒写作结束。保存后通过桌面安装版重新打开 overlap.docx，核对首段、合同编号、续写标题和末行。另有一次草稿出现工具调用文字、一次等待 110 秒未写入，均未保存。尚未验证同一草稿内的并发合并。

## 独立构建 0.30.17

在已配备离线缓存、受控模板、Windows Rust MSVC 和 Ubuntu WSL 的 Node 24 构建机，首次执行 `npm.cmd run setup:engine`，再执行 `npm.cmd run pack:all`。内核与扩展均在插件内。见[准备与验证](docs/architecture/OFFICE-INDEPENDENT.md)。
