# zx-office 文档工作台

公共工程根目录是 zhixun-plugin/plugins/zx-office。主面板、文件面板、模板、编辑器改动在公共源码中完成。平台差异限制在宿主授权、系统文件读写和引擎启动。执行 npm.cmd run pack:all 验证同一代归档，参考[双端验收](docs/architecture/SHARED-PACKAGES.md)。构建和常规双端验收期间保持 src、scripts、package.json、cordis.patch.yml、README.md 不变。输入摘要不匹配时重跑 pack:all。--paired 仅复验 release/paired 中已保留的归档。

- 工作台会话回访需要配套的 zhixun-web 主站构建。主站可见历史栏位于静态工作台 iframe。用 `node scripts/native-test.mjs --sessions --history` 和 `npm.cmd run verify:dual -- --office` 对照原会话、未保存保护与重启。模拟宿主仅在验收临时目录持有合成数据。

- 旧浏览器的压缩附件在本目录用 `node tests/browser-sheet-check.mjs` 对照原生和缺少 deflate-raw 的情况。打包后执行 `npm.cmd run verify:web -- --standalone --no-raw-stream` 检查独立服务中的工作簿合并。能力模拟不能替代 Chrome 86 实机。

- 桌面 Word 启动失败和只读重试在本目录执行 `node scripts/native-test.mjs --fallback`。三类浏览器编辑器断线和重开纳入 `npm.cmd run verify:dual -- --office` 与 `npm.cmd run verify:web -- --standalone`。构建新版本时先完成 pack:all，再执行依赖运行时的全量测试。

- Word 材料写作试点在两端均使用 ZX_WORD_EVIDENCE=1，默认关闭。Web 须有授权的宿主模型。npm.cmd run verify:dual -- --office 对照 Windows 原生选择和浏览器本地材料，使用合成文件及离线模拟模型。外部模型专项保持试点关闭，不提供个人材料。

- Excel 首屏与选区助手验收在本目录运行 `node scripts/home-test.mjs --tasks`、`node scripts/native-test.mjs --sheets --starters` 和 `node scripts/native-test.mjs --sheets --composer`。在隔离环境为 --starters 追加 --live 验证周计划，另加 --starter-chart 验证选区制图。仅用合成数据。客户端用 `node scripts/desktop-test.mjs --integrated --homes --drawer --sheets --review-edits --starters --live --single`。用 Microsoft Excel 只读核对另存的表头、公式和图表系列，关闭不保存。见[评测记录](docs/verification/EXCEL-EVALUATION.md)。

- Word 校对和翻译复用开始页 AI 组与已有建议侧栏。修改校对、选区或修订时运行 `node scripts/native-test.mjs --proof`，再以隔离候选包运行 `node scripts/desktop-test.mjs --integrated --live --word-review`。用 Word 打开输出副本，核对智询署名、手写不被连带追踪、接受与拒绝的正文及选区外文字。启动条件同现有集成验收。模板与共享工具的接入检查见[专业模板开发指南](docs/word/WORD-TEMPLATE-DEVELOPMENT.md)。

- Excel Web 端按当前编辑器本地解析 XLSX、CSV、TSV，禁止把文件路径作为读取许可或把源工作簿上传至引擎。手动导入与助手附件相互隔离。改动后用 node tests/browser-sheet-check.mjs、npm.cmd run verify:dual -- --office 对照原生与浏览器核对、合并、回执和保存结果。

- PPT 的 Web 参考材料仅在宿主模型接入时本地解析，材料卡不携带正文或文件系统路径。改动后运行 node --test tests/slide-materials.test.mjs tests/web-attachment-boundary.test.mjs 和 npm.cmd run verify:dual -- --office，检查分页读取、新建对话清理和原件保留。独立服务另跑 npm.cmd run verify:web -- --standalone。

- Word、Excel、PPT 供一名员工独立处理本地文件。认证、模型配置和正式部署沿用宿主。验收以本人在本地创建、编辑、另存、用目标办公软件复核为准。覆盖本地只读、文件占用、外部修改和恢复。另行开展的部署验证和用户研究不作为本地操作前提。
- 桌面专项验收用 `node scripts/desktop-test.mjs --integrated --live --models` 等对应命令，仅依赖被测办公插件和宿主。装有数图与代码知识工作台的整合预览追加 `--workbenches` 验证跨工作台切换。仅联测需要配置代码知识仓库。
- 隔离工作树执行 PPT 原生写入前，检查工作树 `apps/desktop/.desktop-build/targets/win-x64/runtime/primary-runtime/dependencies/python/python.exe`。文稿校验依赖配套离线运行时，缺失时复用已验证的本机版本，不跳过校验。运行三端历史回访专项前，先用 `node scripts/native-test.mjs --sheets` 和 `node scripts/native-test.mjs --slides --review-edits` 生成合成文件。

- v0.29.4 起三个编辑器的会话默认不展示在外部对话历史。全局搜索使用 uiWorkspace 贡献的工作台入口，点结果按文件和会话归属回到编辑器。保留普通聊天来源和原生历史，不另存消息副本。先运行 `npm.cmd test`、`node scripts/native-test.mjs --sessions --history`，再用隔离整合安装包执行 `node scripts/desktop-test.mjs --integrated --models --live`，验证隐藏、搜索、回访及模型。回访不覆盖未保存修改，不绕过归档、文件或选区检查。

- 三端助手遵循[办公插件运行架构](docs/architecture/OFFICE-ARCHITECTURE.md)。新增内置技能时同时更新 `src/office-policy.ts` 和 `src/office-skills.ts`。模板规则仅供匹配的编辑器本轮使用。通用目录、自动发现、按名读取、历史和工具回执均不得带出专属正文。保护原生编辑器的写入和撤销检查。运行 `node --test tests/office-run.test.mjs tests/office-demand.test.mjs tests/office-route.test.mjs`。共用运行机制变更后离线重建三端和宿主，执行 `node scripts/native-test.mjs --skills --demand --run-policy`，再分别追加 `--sheets` 和 `--slides`。模板切换验证见[验收记录](docs/verification/OFFICE-VERIFICATION.md)。

- 开发 Word 专业模板时参阅[模板开发指南](docs/word/WORD-TEMPLATE-DEVELOPMENT.md)。开源引入模板上传的材料用于生成当前报告内容，取材与核对在内部完成，员工无需另行维护参考资料。分别记录母版可用、技能已接入和实测成稿的验收结果。

- 设计资料按[设计与验收目录](docs/README.md)归档。Word 上传规则遵循[多文件写作实施方案](docs/word/WORD-MATERIALS.md)。改动前后运行 `node --test tests/word-materials.test.mjs tests/assessment-batch.test.mjs`。涉及读取和模型桥时，另验收超过限制的文件、长文中段与末尾更正、原件保留和小窗口停止行为。

- Word 材料写作与单句核对只在隔离宿主设置 `ZX_WORD_EVIDENCE=1` 时开启。每份工作台只编辑一个目标。上传材料是生成、续写、核对的只读输入，待发卡片随本轮消息提交，加号菜单可以停止后续使用。专业模板沿用通用对话，不增加常驻业务表单。本仓库 preview.cmd 在独立开发预览中启用该开关，正式预装不变。严格选区不读取材料。保持编辑器的原生修订和撤销。使用 Node.js 24.22.2 和已有离线依赖，运行 `npm.cmd run engine -- shell`、`npm.cmd run engine -- docs`、`npm.cmd run build`、`npm.cmd test` 和 `node scripts/home-test.mjs --word-evidence`。Windows 隔离候选设置 `ZX_OFFICE_TEST_DIR` 和 `ZX_OFFICE_TEST_SHA256` 后执行 `node scripts/desktop-test.mjs --integrated --live --word-evidence` 和 `node scripts/desktop-test.mjs --integrated --live --word-draft`。仅使用中性母版及试点合成材料。用 `scripts/word-evidence-open.ps1` 的 `-Digest` 参数核对另存文件，整篇起草时加 `-Draft`。自动代选、系统对话框人工操作和原生 Word 检查分别记载。
- 纪要补交按 `docs/verification/WORD-PILOT.md` 的 `complete`、`staged`、`daily` 分组串行运行，避免多个客户端争用系统对话框。`failures` 只用于受控回放。对照请求次数、实际变更、一次撤销和原生 Word 重开。字体复验用 `--word-fonts`，开启修订时加 `--font-tracked`。字符样式用 `--font-style`，主题映射用 `--font-theme`，扩写用 `--font-expand`。直接改写并核对修订用 `--font-chat --font-tracked`。仅在 `node scripts/home-test.mjs --word-evidence --word-fonts --font-guard` 回放未写入却声称完成、同文替换与无据扩写。
- 保存复验在 `node scripts/desktop-test.mjs --integrated --live --word-evidence` 后分别加 `--word-lock`、`--word-layout`、`--word-toc`，串行运行。只锁定本轮生成的文件。目录逐项复核使用 `scripts/word-toc-check.ps1`，指定已授权合成报告的 `-Sample` 和事先核对的 SHA-256 `-Digest`。

- Word 交付与回退按 [试点复验](docs/verification/WORD-PILOT.md) 执行。设置已核验的安装包目录和摘要，隔离客户端用 `node scripts/desktop-test.mjs --integrated --live --word-handoff` 生成合成稿并核对侧栏回访、同盘改名、另存独立性。用输出的交付件摘要执行 `scripts/word-evidence-open.ps1 -Handoff -EditCopy -Digest`，在 Word 副本改词并重开。旧包用 `--integrated --skip-key --word-fallback --handoff-sha=` 加同一交付件摘要验证离线回退。不要把安装包摘要和文件摘要混用。试点记录和合成稿不提交。
- Word 主笔辅助验收在上述 `--word-evidence` 回放和真实客户端命令后分别追加 `--word-author`、`--word-boundaries`、`--word-manuscript`。三组分别验证无附件润色及原生修订、长转录及冲突换序、手写底稿第二处重复句及格式保真。手写底稿使用已核对摘要的 E 副本。`--word-evidence --word-repeat` 依次用 A、AB、ABC、ABD 四组材料在 12 份独立 E 副本上执行首轮核对，保留顺序、是否允许采用及请求范围。用 `pwsh -NoProfile -File scripts/word-evidence-open.ps1 -Author -Digest <SHA256>` 由 Word 只读检查接受和拒绝，手写底稿改用 `-Manuscript`。只上传合成材料，测试记录保留在本地。回放不计真实模型验收。

- 开源引入评估使用 `src/templates/open-source-review/template.docx` 的中性母版，保留原生表格。更新后运行 `./scripts/minutes-preview.ps1 -Python python -OpenSource`，预览按母版 SHA-256 命名。卡片和预览首页显示完整封皮，内页单页翻阅。单位版使用 `.evidence/open-source-review.docx`、`-Local` 和 `ZX_REVIEW_LOCAL_SHA256`，带标识的母版、预览和构建产物禁止提交。用 `node scripts/home-test.mjs --open-source-review` 验证两个入口、另存重开及母版隔离。

- v0.28.0 起，纪要按 `references/gb-t-9704-2012.md` 和 `references/layout.md` 分别维护国标条款与单位例外。变更母版后用 `scripts/minutes-preview.ps1` 从 Word 重绘两页预览。只有中性模板及其同摘要预览进入 Git。运行 `python src/skills/committee-minutes/scripts/check_layout.py src/skills/committee-minutes/assets/template.docx`，再查工作台另存稿。渲染和离线构建见 [委员会纪要](docs/word/templates/COMMITTEE-MINUTES.md)。

- v0.29.50 起，Word 欢迎页的常用和模板中心共用 `src/word-templates.ts` 的真实内置模板清单。只展示实际接入的母版，个人模板独立保存。仅有一个分类时隐藏分类筛选，不恢复预置示例。运行 `node scripts/home-test.mjs --tasks --word-home`、追加 `--first-visit`，以及 `node scripts/home-test.mjs --tasks` 核对旧收藏、空白新建和跨页面入口。

- v0.27.0 起，技术架构委员会纪要走原生 DOCX 新建。通用母版、Skill、体例、正反例和校核脚本在 `src/skills/committee-minutes`。本地单位版只用 `.evidence/committee-minutes.docx`，构建 docs 前提供已核对的 `ZX_MINUTES_LOCAL_SHA256`，禁止提交原件、真实名称版本和历史人名。运行 `node --test tests/committee.test.mjs`、`node scripts/home-test.mjs --committee`、`node scripts/home-test.mjs --tasks --word-home`。候选桌面用 `node scripts/desktop-test.mjs --skip-key --homes --drawer --word-home --committee`，仅在获准隔离环境另跑 `--integrated --live --committee-live`，此路径限定使用仓库中的中性合成样本。详见 [委员会纪要](docs/word/templates/COMMITTEE-MINUTES.md)。

- v0.29.49 起，办公首页和三个专业欢迎页共用文件入口，不挂载对话或任务输入控件。Word 母版与 PPT 起草示例分开，Excel 不展示测试模板。用 `node scripts/home-test.mjs --tasks` 和 `node scripts/home-test.mjs --home-switch` 验证首页与切换。运行 `node scripts/home-test.mjs`，桌面用 `node scripts/desktop-test.mjs --skip-key --homes --drawer --word-home` 核对。

- v0.24.0 起，文字欢迎页只提供模板和文件操作，助手在编辑器内使用。常用模板直接创建可编辑草稿，模板库先预览再创建。保留当前未保存文档和最近文件的恢复路径。时间只使用实际访问记录。运行 `node scripts/home-test.mjs --tasks --word-home` 和 `node scripts/home-test.mjs --tasks`，候选桌面加 `--homes --drawer` 验收。

- PPT 功能区和页面快捷栏同步隐藏 AI 配图。AI 内容审校逐页列出修改建议，保留原文。AI 美化依据当前页的元素和样式排版，不附带页面截图。合成样本使用本机 python-pptx。运行 `node scripts/native-test.mjs --slides --ppt-actions` 检查工具权限，再用指定目录和哈希的隔离候选包运行 `node scripts/desktop-test.mjs --integrated --live --ppt-actions --ribbon`。对另存的两页样本运行 `pwsh -NoProfile -File scripts/powerpoint-test.ps1 -Sample 文件名 -CompleteDeck -ExpectedPages 2`。

- PPT 生成默认按启动顺序逐行显示真实操作与用时，保留可折叠摘要和缩进竖线。完成或失败在原行更新，重试另起一行。点开对应操作才按可见文稿字段流式显示大纲、页标题和正文，不展示更新次数。内部推理、工具参数、排版 JSON 和用量不进入界面或历史。保活信号不计作模型更新，写入结果以编辑器回执为准。运行 `node scripts/native-test.mjs --slides --progress` 和 `node scripts/native-test.mjs --slides --group --parallel-progress`，在隔离桌面整稿验收命令中追加 `--stream` 检查实际增量和回看。

- v0.22.0 起，三种专业助手复用引擎已有的区域标记，禁止为显示标记切换到接管模式。Word 用审阅窗格，Excel 只展示已应用的计划，PPT 按页面路径和对象标识定位。PPT 自动恢复由工作台确认，取消保留副本，人工编辑后由引擎拒绝旧快照。串行运行 `node scripts/native-test.mjs --slides --review-edits` 和 `node scripts/native-test.mjs --sheets --rapid --conflict --review-edits`，Word 运行 `node scripts/native-test.mjs --sessions --recovery`。隔离候选桌面运行 `node scripts/desktop-test.mjs --integrated --slides --sheets --drawer --live --word-recovery --review-edits`，只用合成文件。

- PPT 生成改动运行 `node --test tests/slides-progress.test.mjs` 和 `node scripts/native-test.mjs --slides --progress`，核对慢响应、断流、停止及大纲失败后的请求数。完整生成需在获准的模型环境用独立桌面预览从空白文稿输入合成要求，核对进度、逐页可编辑内容、另存、重开与历史。使用 `pwsh -NoProfile -File scripts/powerpoint-test.ps1 -Sample 文件名 -CompleteDeck` 检查四页合成样本。追加一页和完整生成分别记录。

- v0.11.0 起，正式预装与集成预览使用同一份独立归档。引擎和两个原生程序随包交付，兼容的智询桌面版提供 Electron 和版本加密依赖。开发页面快速预览仅更新开发运行时。独立包执行 `npm.cmd run pack:offline`、`node scripts/portable-test.mjs`。

- 按 GenOffice 原版的首页、功能区、文档内会话和同页编辑交互实现。工作台抽屉的文档入口在展开和收起时都使用蓝色折角文档图标。首页、Word 功能区和助手侧栏沿用桌面欢迎页的 icon.png，助手名称统一为「智询」，保留 AI 总结等操作名称和文件类型标识，保留许可证与 NOTICE。保持原始基线不变。首页不提供 AI 问答。Word 从编辑器进入智询会话，Excel、PPT 暂时保留各自的独立对话。
- 保留人工未保存内容，避免打开新文件后重复执行上一份文档的快捷指令。密钥只在主进程使用，不随源码、日志、截图或配置备份。MCP 预留并默认关闭。
- 仅修改本插件。运行时与独立预览目录按 package.json 版本区分。旧版 runtime/native-brand 仍由 v0.2.1 使用。发布新版本前先递增版本，除下述本机工作台页面更新外，禁止覆盖已安装版本所引用的运行时。保护正式清单、用户配置、日常预览和可回滚版本的运行时。
- 使用本地锁定依赖。按 README 运行 npm.cmd run engine、npm.cmd run build、npm.cmd test、node scripts/home-test.mjs、node scripts/native-test.mjs、node scripts/native-test.mjs --recovery。单文档用 node scripts/native-test.mjs --single 验证未保存保护和保存重开，在桌面版使用智询默认模型验证框选批改和改名会话。系统对话框验收单独运行，同一版本只留一个测试编辑器。工具栏改动还要用 node scripts/native-test.mjs --ribbon 和 node scripts/desktop-test.mjs --ribbon 验证。打包运行 npm.cmd run dev 和 pwsh -NoProfile -File scripts/package.ps1。候选包运行 node scripts/desktop-test.mjs --live 验证同段冲突与保存重开，按仓库规则核对两种启动页、完整桌面预览与发布哈希。真实模型使用合成样本，在编辑器内输入指令，验证右侧正文、修订、人工修改、保存重开和历史会话。
- Excel 从文档工作台内的绿色 X 入口打开。使用固定版 GenOffice-KW Sheets 的编辑器、选区、模型操作、原生恢复与保存流程。禁止修改参考工程。保持工作簿会话独立、MCP 关闭。
- npm.cmd run native:sheets 默认离线按两个 Cargo.lock 编译，保留 runtime/sheets-vendor。重新下载需先确认。npm.cmd run engine 构建 docs、sheets、slides、shell 四个模块，单独修改表格渲染用 npm.cmd run engine -- sheets，预加载变更用 npm.cmd run engine -- shell --assets-only。发布后保留该版本的原生引擎及旧页面资源。
- Excel 新工作簿的临时 XLSX 不作为会话键。首次保存后绑定文件，切换工作簿时清空上一个文件的消息、模型上下文和附件。用 `node scripts/native-test.mjs --sheets --composer` 验证首次保存、切换与独立引擎重启后的历史恢复。
- 表格改动串行运行 node scripts/native-test.mjs --sheets --rapid --conflict 和 node scripts/native-test.mjs --sheets --recover-book。后者等待一次原生 30 秒恢复周期，只中断该测试的独立引擎。真实模型验收在桌面测试脚本增加 --live，核对插行后连续填值、公式计算、选区地址、手动修改后撤销失效和历史重开。桌面候选用 node scripts/desktop-test.mjs --sheets --drawer --live --ribbon，安装后用 --published --sheets --drawer 核对。使用合成文件并以本机 Excel 只读复算，记录原件哈希。
- 多工作表、公式和图表变更用 node scripts/native-test.mjs --sheets --analysis 和追加 --immediate 验证。模拟模型只替换流式返回，工作表、公式计算与保存均用真实引擎。核对发送后切换标签的默认读取、固定选区和历史引用、跨表 SUMIFS、原生图表来源、保存后文件内的图表缓存。测试应等待「已保存」回执后再读取磁盘文件。真实模型在桌面用 node scripts/desktop-test.mjs --sheets --drawer --ribbon --analysis --live。按日志中的合成工作簿名运行 pwsh -NoProfile -File scripts/excel-analysis.ps1 -Sample 文件名，复算、检查图表联动并确认原件哈希不变。
- Word 沿用原生正文标记和删除、格式气球。审阅窗格提供按轮折叠和逐条、整轮处理，左侧只保留对话。智询文字按本轮标识分组，不按作者、时间或快照猜测。文件路径与摘要都匹配时才恢复本机分组。用 node scripts/native-test.mjs --turn 回放 .evidence/人机同写-保留修订.docx 的合成正文，检查人工修订、单条处理后整轮操作、两轮隔离、拒绝、撤销、接受、保存重开。追加 --show 打开独立演示。桌面验收用 node scripts/desktop-test.mjs --turn --live，保持 MCP 关闭。
- 只调整本机桌面预览版页面时，Word 用 npm.cmd run preview:docs，Excel 用 npm.cmd run preview:sheets。单独编译，保留旧入口和资源，切换页面入口，无需打包安装。不要强退正在使用的客户端。审阅改动运行 node scripts/native-test.mjs --turn --review-focus，检查原文高亮、跨屏定位、气泡按钮和右键处理替换及保存重开。桌面预览空闲时运行 node scripts/desktop-test.mjs --published --turn --review-focus。
- 修订气泡底色依据正文实际纸张边界绘制，气泡排布保留正文内容区范围。时间与审批按钮在同一行切换。只允许同一轮内唯一、相邻且无冲突的删除与插入在气泡中一起处理，使用当前文档的修订对象。审阅窗格保留逐条和整轮处理。涉及修订区分页时，运行 node scripts/native-test.mjs --markup-pages，用三页样本检查段间、段内分页，核对深浅页面和 70%、100%、150% 缩放下的边缘偏差不超过 1 像素。
- Word、Excel 和 PPT 在发送键旁复用智询原生 ModelSelect、宿主 modelCatalog 和模型可用性检查。禁止从办公插件调用会改写宿主默认值的 setManagedModel 或 selectModel。Word 首发前只暂存当前文档选择，既有会话只改有权操作的当前会话。Excel 和 PPT 各自临时选择，编辑器之间不得串用。运行 `node scripts/native-test.mjs --models`，分别追加 `--sheets` 和 `--slides` 核对模型菜单及键盘交互。运行 `node scripts/native-test.mjs --composer` 及追加 `--sheets` 的版本，检查深浅主题、禁用、发送、停止和文档历史。每次递增版本先核对该版本的 XLSX 引擎与剪贴板助手，缺失时按 README 离线准备。
- Word 正文和修订气泡在确认编辑器接管右键后才阻止桌面原生菜单，保留聊天输入框的系统菜单。运行 node scripts/native-test.mjs --context-menu 检查选区、连续右键、取消和输入框，运行 node scripts/native-test.mjs --markup-pages 检查气泡。桌面预览空闲时运行 node scripts/desktop-test.mjs --published --context-menu，用独立测试目录验证两种主题下的单行和跨行选区。
- 从 v0.3.5 开始，Word 仅允许一份活动文档，保留同一文档内拆分。停用版本历史和邮件合并，保留旧数据、原生异常恢复、旧对话与审阅分组。覆盖工具栏、快捷键、预加载接口和 AI 工具。运行 node scripts/desktop-test.mjs --published --single --ribbon 检查桌面版，--markup-pages 检查标尺和正文两端偏差均不超过 1 像素。
- MCP 关闭也包括搜索库内部匿名 Parallel MCP 备用调用。引擎构建后检查 Word、Sheets、shell 主程序均不含 search.parallel.ai/mcp 或 parallelMcpSearch。网络检查区分渲染页、主进程和外部程序。

- v0.3.6 起，Word 和 Excel 使用智询宿主 agentDefaultModel.currentSelection() 与 llm.stream。禁止在工作台内读取或传递模型密钥、指定远程端点或回退到其他提供商。保留本机模型桥鉴权、MCP 关闭、主进程网络限制和页面 CSP。禁止恢复 Genspark、搜索、云媒体、Zotero、外链或远程图片下载。
- 比较仅从可见编辑器只读选择 DOCX，不复用打开文档、授权写入和最近列表逻辑。运行 npm.cmd test、node scripts/native-test.mjs --offline、node scripts/desktop-test.mjs --published --offline --ribbon。Word 和 Excel 真实模型从桌面用 node scripts/desktop-test.mjs --live --sheets --drawer 验收，已发布安装包追加 --published。
- 长稿验收在 `--integrated --deck --group --live --ribbon` 后追加 `--pages=10`、`--pages=20` 或 `--pages=35`，每次新建隔离会话。按同一页数运行 `pwsh -NoProfile -File scripts/powerpoint-test.ps1 -Sample 文件名 -CompleteDeck -ExpectedPages 10`。复核每个 REVIEW 和源数据对应关系，分别报告模型耗时、重试、页数、保存重开、可编辑性及排版问题。单次成功不能推断稳定率。

- PPT 集团汇报模板仅在构建机本地读取校验过的版式库，禁止向模型发送模板、标识和源演示文稿。普通空白整稿生成用 `node scripts/native-test.mjs --slides --group` 核对停止、重试、字段校验及保存。桌面用 `node scripts/desktop-test.mjs --integrated --deck --group --live --ribbon` 验收获准模型的合成四页样本，再用 `scripts/powerpoint-test.ps1 -Sample 文件名 -CompleteDeck` 检查成稿。另验原有自由设计与追加编辑。插件升版后先在技能管理器执行 `npm.cmd run build:office` 更新办公基线，随后生成预览清单。

- PPT 从文档工作台内的橙色 P 入口打开，按演示文稿隔离聊天。沿用智询宿主模型、本机网络限制、页面 CSP 和 MCP 关闭设置。用 node scripts/native-test.mjs --slides 检查备注、另存、追加页面和打开。候选运行 node scripts/desktop-test.mjs --slides --live --ribbon，发布后运行 node scripts/desktop-test.mjs --published --slides --offline --ribbon。关闭测试用的 PowerPoint 后再对合成样本运行 pwsh -NoProfile -File scripts/powerpoint-test.ps1 -Sample 文件名，检查文字可编辑且原件哈希不变。
- Word 功能区沿用原生折叠状态和快捷键。显示菜单在窄窗口保持可见，仅对可滚动方向应用渐变模糊，深浅主题都要验证。运行 node scripts/native-test.mjs --ribbon 检查 760、1024 和 1600 像素宽度。
- v0.7.0 起只在抽屉和 main 插槽注册 zx-office「文档工作台」，保留蓝色折角图标。Word、Excel、PPT 复用各自的编辑器、文件和会话。隐藏编辑器时不能销毁 iframe。菜单共用 src/ribbon-menu.tsx 和 src/ribbon-menu.css，三种布局按编辑器类型记在桌面本地配置中。运行 node scripts/native-test.mjs --unified 检查跨类型未保存保护和完整重启。桌面候选运行 node scripts/desktop-test.mjs --slides --sheets --drawer --ribbon --live，发布后用 --published --slides --sheets --drawer --ribbon --offline 再验收。改变抽屉结构时更新 dsh-worktable/01_content 的版本及正式预装清单，禁止覆盖旧抽屉归档。
- Word 从 v0.9.0 起在现有工作区按文件关联多条智询会话。仅首次发送才创建，成果沿用来源，本地优先恢复上次查看的会话，其次最近可用会话。标题栏复用 IconNewChat、IconClock，时钟打开本文历史，不常驻选择器。另存不复制历史，首次保存保留未命名文件的关联。旧记录只读，禁止自动导入模型。工作区或会话失效后拒绝写入。MCP 保持关闭。运行 npm.cmd test、node scripts/native-test.mjs --sessions 和 node scripts/desktop-test.mjs --sessions --live。分别记录模拟宿主与真实客户端结果。
- v0.13.0 起，Word 在员工配置的固定文档工作区创建新会话。按文件列出有权访问的会话，旧会话和成果保留原归属。侧栏内分页、切换和接续，禁止显示工作区选择或跳回主聊。验收使用 `node scripts/desktop-test.mjs --sessions --host-roundtrip --drawer`。全部交付强制零互联网依赖，禁止公网和运行时下载，真实模型仅使用获准的企业内网服务。新对话独立，长对话在原会话按请求预算自动摘录早期要求，保留近期完整问答，不额外调用模型、不回写摘要。本文历史只列本文会话，旧日志原样保留，不查询、不导入。按会话和文件隔离编辑轮次，关联表只存定位信息。记忆只从当前宿主的 Mnemon 个人快照获取。用 `node scripts/desktop-test.mjs --sessions --live --memory` 验收随机个人代号、原会话追问与重开。
- Word 导图更改后运行 `node --test tests/mind-map.test.mjs` 和 `node scripts/native-test.mjs --mindmap`，用合成模型回放检查大图、深浅主题、增删改、四种文件另存和 DOCX 重开。企业内网模型与第三方导图软件另行验证。
- 主聊转入使用隔离预览和合成文件。在集成验收命令上追加 --reply-transfer 验证回复核对与转入。另用 node scripts/desktop-test.mjs --integrated --live --markdown-transfer 和 node scripts/desktop-test.mjs --integrated --live --office-transfer 工作簿文件名 演示文件名。后者只接受本轮原生测试生成的 orders-数字.xlsx 和 slides-数字.pptx，按工作副本打开并核对原件。
- v0.19.0 起，三种文件共用文档工作台。办公首页、文字、表格、演示通过页内导航切换。抽屉只显示文档工作台，各类模板或示例留在对应欢迎页。任务模板预填助手，用户核对后发送。运行 node scripts/home-test.mjs --tasks 验证三类任务和聊天转入，在集成桌面验收时追加 --homes --drawer 检查单入口、排序、置顶与还原。文件选择器及最近列表自动分流。编辑器左侧返回首页，首页返回智询。文件名和保存操作在底部状态栏。保留后台编辑器的尺寸，防止表格隐藏后发生零宽度重排。src/catalog.ts 合并三种最近记录，只接受本地允许列表和系统文件选择器签发的一次性标识。原有跨类型顺序未知，保留各自相对顺序并交错显示。新记录只额外保存路径摘要顺序。
- 运行 node scripts/native-test.mjs --slides 和 node scripts/native-test.mjs --sheets 后，使用本轮通过验收的合成文件名运行 node scripts/home-test.mjs --mixed 演示文件名 工作簿文件名。核对三种文件首次进入、搜索、收藏、同名文件、未保存保护和返回。新建由首页发起，不根据工作簿状态回执是否到达自动新建。用 node scripts/native-test.mjs --sheets --recover-book --home-recovery 验证从统一首页恢复未保存工作簿。运行 node scripts/native-test.mjs --unified 检查返回、切换、布局和重启。桌面验收沿用上面的命令。
- v0.21.1 起，Word、Excel、PPT 的 Token 用量仅由网关记录。办公模型桥和编辑器忽略用量事件，不写入回复和会话，不延长空闲超时。保留上下文预算与输出限制。Word 的会话定时检查只验证文件与权限。写入前校验目标，流式写入时按编辑事务跟踪草稿区。允许移动光标和修改其他段落。改到草稿或整篇改写时修改原文要停写并保留人工编辑。等待用户处理时只展示一处草稿操作。运行 `node scripts/native-test.mjs --recovery`、`node scripts/native-test.mjs --sessions --recovery` 和 `node scripts/native-test.mjs --sessions --recovery --revoke` 检查断流接续、采用、放弃及会话失效。桌面用 `node scripts/desktop-test.mjs --integrated --live --complete-writing` 验证移动光标后正常续写，去掉 `--complete-writing` 验证修改草稿后停写。两种情况均检查保存重开。
- v0.21.2 起，Word 文件打开前的自动恢复确认由当前工作台显示。文档打开前 iframe 仍然隐藏，不依赖后台引擎的系统弹窗。用户取消、按 Esc 或超时都必须保留原件和草稿，放弃草稿需要二次确认。运行 `node scripts/home-test.mjs --word-recovery`，使用独立桌面预览运行 `node scripts/desktop-test.mjs --integrated --word-recovery --live --complete-writing` 检查最近文档与本地文件选择器。验收仅使用合成的原件和恢复副本。
- v0.23.0 的选区、校对、排版检查和逐页草稿通过 `scripts/upstream.mjs` 复用固定版 GenOffice 模块。运行 `node scripts/native-test.mjs --proof` 和 `node scripts/native-test.mjs --slides --review-edits`，检查选区外正文隔离、越界工具拒绝、校对替换和提交前画布。集成桌面真实模型验收可在 `--live --complete-writing` 后追加 `--selection`。
- 构建后运行 `node scripts/read-only-test.mjs` 和 `node scripts/native-test.mjs --fallback` 检查预览权限与重试。用 `node scripts/native-test.mjs --disk` 验证外部改写，分别追加 `--manual`、`--sheets`、`--slides` 覆盖 Word 未保存编辑另存、Excel 和 PPT。仅使用独立测试目录及合成样本。

- Excel 多附件 E03 只使用合成或授权材料。使用桌面离线 Python 运行 `python -I -X utf8 -B scripts/attendance-sample.py`（本文命令中的 python 指配套解释器），首次生成 .evidence/attendance-e03，后续复用已核对摘要的样本。执行 `node scripts/native-test.mjs --sheets --sources` 验证故障注入、撤销与保存。按安装包路径和摘要设置隔离环境后执行 `node scripts/desktop-test.mjs --integrated --homes --drawer --sheets --review-edits --sources --live --single`。用 `python -I -X utf8 -B scripts/attendance-sample.py --check` 追加本次输出路径逐行复核；无其他 Excel 实例时用 `pwsh -NoProfile -File scripts/excel-attendance-test.ps1 -Sample` 追加同一输出的文件名。打包会重建 dist，须与原生验收串行。验收文件保留在本地。

- E04 在 E03 样本基础上，用配套桌面 Python 执行 python -I -X utf8 -B scripts/reconcile-sample.py 生成独立合成台账。已有 .evidence/finance-e04 时复用并核对原件摘要。执行 node --test tests/reconcile.test.mjs tests/sheet-save.test.mjs tests/office-run.test.mjs，原生及隔离桌面 E03 命令追加 --reconcile。对另存的 reconcile 工作簿运行 python -I -X utf8 -B scripts/reconcile-sample.py --check 并追加路径，再以同一文件名运行 scripts/excel-attendance-test.ps1 的 -Sample 参数。要核对原始编号、两侧差额、部分收款、退款、异常原因与整批撤销，不能只看模型答复。
- 本地候选使用 node scripts/candidate.mjs，同步读取 dsh-worktable/01_content/package.json 的实际版本。0.29.51 与抽屉 0.1.13 联测，使用同版本离线包，保持正式预装清单不变。桌面验收带 --homes --drawer，核对管理窗口只有文档工作台总入口，旧的文字、表格、演示、模板中心固定项不出现。

- E05/E06 先用桌面配套 Python 运行 `python -I -X utf8 -B scripts/task-sample.py --hr`。人力部合成样本在 .evidence/training-e56。用 `node scripts/native-test.mjs --sheets --sources --tasks --hr --check-labels` 核对重复、整批撤销、公式重算和中文标签。去掉 --hr 可回归演练报送，先用同一生成器不带 --hr 生成样本。工具栏制图用 `node scripts/native-test.mjs --sheets --chart-types`，追加 --chart-limit 测 2000 格边界。隔离客户端带 --integrated --sheets --review-edits --sources --tasks --hr --chart-types --check-labels --live --single。仅使用合成文件与隔离身份。用相同 Python 命令追加实测培训结果与空表两个路径逐行核对，再将两个文件名分别传给 scripts/excel-progress-test.ps1 的 -Sample，用 Excel 只读复算。检测到其他 Excel 实例时等待，不强退。

- 人力三场景使用原 E03 和 E05 合成输入，在配套 Python 执行 `python -I -X utf8 -B scripts/staff-sample.py` 生成独立副本。原生回归 `node scripts/native-test.mjs --sheets --sources --staff`，客户端 `node scripts/desktop-test.mjs --integrated --homes --drawer --sheets --review-edits --sources --staff --live --single`。将另存文件路径追加给同一个 Python 命令全量比对，文件名传给 `scripts/excel-progress-test.ps1 -Sample` 用 Excel 重读。隔离环境仅限合成材料，样本、实测工作簿、审计和证据不提交。

- Excel 对话附件预览用上述人力三场景输入，在原生及隔离客户端的 `--sheets --sources --staff` 命令上追加 `--attachment-preview`。原生用文件选择器核对预览字节摘要，真实客户端用智询侧栏复查发送前后、切换、缩放、移除、草稿、CSV、图片和原件改写。共享预览变更另跑 `node scripts/desktop-test.mjs --integrated --live --word-evidence --attachment-preview` 复查 Word 合成材料，使用当前候选路径与摘要。详见[验收记录](docs/verification/EXCEL-EVALUATION.md)。

- 成果卡回归在配套 ai-web 主站完成 npm.cmd run build 后，回本目录运行 npm.cmd run pack:all 和 npm.cmd run verify:web -- --deliveries。需要完整双端回归时运行 npm.cmd run verify:dual -- --office，包含该专项。使用临时目录中的合成成果和模拟身份，禁止连接真实企业文件。

- 从 0.30.13 起，回答正文转入的双端校验与任务指令共用 src/reply-transfer.ts。桌面专项用 node scripts/home-test.mjs --tasks --draft --reply-options，Web 用 npm.cmd run verify:web -- --deliveries。两项纳入 npm.cmd run verify:dual -- --office。表格和演示只能预填，不能自动发起模型轮次。

- 另存为用 npm.cmd run verify:web -- --save-as --office 验证独立工作副本、浏览器私有文件系统写入与错误恢复。Windows 本机 Chrome 的真实窗口另用 npm.cmd run verify:web -- --save-as --system-picker --office。仅在当前用户的交互式 Windows 环境使用，测试限定本次启动的 Chrome 与它的文件对话框进程及验收临时目录。Office 应用已打开时不接管。桌面 Word 外部改稿用 node scripts/native-test.mjs --disk --manual。

- Web 异常恢复用 npm.cmd run verify:web -- --recoveries --office，已并入 npm.cmd run verify:dual -- --office。等待编辑器实际定时写出合成文件，检查 Linux 服务重启、恢复文件和原件、继续编辑、手动保存或不保存。桌面恢复依次用 node scripts/home-test.mjs --word-recovery、node scripts/native-test.mjs --sheets --recover-book --home-recovery 和 node scripts/native-test.mjs --slides --review-edits。变更 Linux 生成代码的恢复写入点时核对 scripts/linux-checkpoint.mjs 的三处唯一匹配，保留原生加密、计算保护和保存确认。

- P07、P09、U01 的 K162 至 K168、H081 和 H082 记录同源编译和试用。pack:all 后运行 node tests/xlsx-pair.mjs 核对两个归档程序实际计算值，node tests/preview-web.mjs --smoke 核对试用下载。人工试用执行 node tests/preview-web.mjs。仅使用合成样本。workbench-http-kernel.mjs 替代部分界面服务，不得用此结果宣称真实 DSH 宿主或 Java 系统已验收。
