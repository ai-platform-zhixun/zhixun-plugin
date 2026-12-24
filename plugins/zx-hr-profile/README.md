# 人力画像工作台

[流式数据问答与紧凑分析视图](docs/streaming-insights.md) · 0.1.23。通过 WeKnora 人力统计服务只读查询，先展示复算图，再在智询中按所选模型的真实响应展示解读。

[九维动态分析](docs/dimension-exploration.md) · 0.1.22。按当前范围生成维度小结与查询方案，按需比较、换图、局部应用和跨维度分析。方法只保存参数，重开按当前对象重新计算。沿用本机拟真数据与桌面模型目录。

[工时动态分析](docs/hour-exploration.md) · 0.1.21。组织工时和个人投入在有模型时生成默认解读，问题可动态组合计算与图形。按需应用并保存计算方法。沿用校验过的 hr-studio-017.py 和同一 Windows 拟真快照。工具栏仅保留当前维度动作。

[员工概览](docs/employee-story.md) · 0.1.17。Windows 本机拟真数据仅使用单独安装并校验的 hr-studio-017.py。进入员工概览查看任职、考核、代表任务和面谈问题。点击 AI 生成画像查看带依据的经历优势和发展问题，亦可单独发起轨迹洞察、面谈建议。旧版连接器仅用于原版本。

[模型生成画像](docs/generation.md) · 0.1.16。Windows 开发快照仅接入拟真版。单独校验并安装 hr-studio-016.py。选择宿主模型生成分析，验证通过后可应用图表。仅当前工作台使用所选模型，无模型可切换本地统计。前版模型输入及数据连接说明仅适用于对应旧版本。

[组织与工时场景](docs/portrait.md) · P15 / K197 / H091。本机虚拟开发环境单独安装 scripts/hr-source.py 到用户目录 .zhixun/hr-20261219/hr-studio-015.py 并核对摘要。旧插件仍使用 013。设置 HR_ELECTRON 为本机桌面项目的 Electron 可执行文件，构建后执行 node scripts/portrait-electron.mjs 验证下钻、热力图、双主题和返回。仅在本机保留验收图。

公共插件 `zx-hr-profile` 0.1.15，面向智询 Windows 桌面 DSH 0.3.0-rc.2。独立注册主面板，使用 DSH 的 React、layout、slots 和可选 worktableDrawer。左下角完整抽屉入口配合桌面 0.1.15 抽屉候选使用。未注册抽屉目录时保留原生侧栏入口。插件停用释放样式、入口和事件监听，不绑定主会话。

## 入口与数据

[维度工具栏与分区解读](docs/regions.md) · 选维度后使用专属工具，点击分区的 AI 解读可继续查口径、看明细和核查。

[组织子画布与智询](docs/canvas.md) · 支持图表按钮、问题胶囊和连续追问。数字仅来自本机。可选宿主模型只接收通用词和卡片标识。

[WeKnora 连接方式、范围与验证](docs/weknora.md) · 组织首页、四维、六态和传统看板使用本机只读虚拟快照。点击组织名称，先选集团或一级单位，再选该单位下的统计部门。各维度可保存专题与分析方法。断开后不会用示例补齐。

[九维智能画布](docs/studio.md)使用本机虚拟快照，支持按姓名或完整工号查找、14 项标签交集及专题复算。指标由本地计算，部分组织图表同义表达可选用受限模型识别。未面向员工发布。

## 本地构建和验证

Node 24.9 及以上。项目内运行 `npm ci --offline` 准备已缓存依赖，`npm run typecheck`、`npm test` 验证，`npm run pack:release` 输出 `release/zx-hr-profile-0.1.15.tgz`。设置 HR_EVIDENCE 指向本地截图目录。Windows 候选包使用 `node scripts/desktop-test.mjs` 依次传入桌面仓根目录、安装包绝对路径及 SHA256。该脚本只连接本轮启动的 Electron 桌面窗口，不启动外部浏览器。正式预装清单不变。

[需求与实施计划](docs/plan.md)
