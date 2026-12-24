# 人力画像工作台

公共插件 `zx-hr-profile` 0.1.12，面向智询 Windows 桌面 DSH 0.3.0-rc.2。独立注册主面板，使用 DSH 的 React、layout、slots 和可选 worktableDrawer。左下角完整抽屉入口配合桌面 0.1.15 抽屉候选使用。未注册抽屉目录时保留原生侧栏入口。插件停用释放样式、入口和事件监听，不绑定主会话。

## 入口与数据

[组织子画布与智询](docs/canvas.md) · 支持图表按钮、问题胶囊和连续追问。数字仅来自本机。可选宿主模型只接收通用词和卡片标识。

[WeKnora 连接方式、范围与验证](docs/weknora.md) · 组织首页、四维、六态和传统看板使用本机只读虚拟快照。点击组织名称，先选集团或一级单位，再选该单位下的统计部门。仅在工时投入按维度保存与重开专题。断开后不会用示例补齐。

员工画像仍为独立演示，未查询个人档案。智询只匹配预设问题并给出本地统计解读，不调用外部模型。未面向员工发布。

## 本地构建和验证

Node 24.9 及以上。项目内运行 `npm ci --offline` 准备已缓存依赖，`npm run typecheck`、`npm test` 验证，`npm run pack:release` 输出 `release/zx-hr-profile-0.1.12.tgz`。设置 HR_EVIDENCE 指向本地截图目录。Windows 候选包使用 `node scripts/desktop-test.mjs` 依次传入桌面仓根目录、安装包绝对路径及 SHA256。该脚本只连接本轮启动的 Electron 桌面窗口，不启动外部浏览器。正式预装清单不变。

[需求与实施计划](docs/plan.md)
