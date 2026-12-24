# zhixun-plugin 工作规则

本仓库存放智询桌面端与 Web 端使用的公共插件源码。文档工作台唯一源码在 plugins/zx-office。用 npm.cmd run pack:all 同时构建，用 npm.cmd test 和 npm.cmd run verify:dual 验收。两端只维护 src/client.tsx 和 scripts/build-client.mjs。双包及 Linux 归档必须和同次构建的 comparison.json 匹配，不能混用并行任务的同名产物。已安装 Office 的 Windows 验收机可用 npm.cmd run verify:dual -- --office 只读核对三类文件，用 npm.cmd run verify:web -- --standalone 验证无模型服务。DSH Web 静态授权沿用本次访问路径，HTTPS 的工作台 Service Worker 只透传同工作台静态 GET / HEAD，不转发任意自定义头。必须实测撤权和自然到期。在已授权的隔离开发机上用 npm.cmd run verify:dual -- --live-write --office 验证双端真实工具写入，仅允许固定合成任务。默认命令保持离线。双端技能目录验收包含两套 DSH 原生注册表和合成技能，单独验证桌面用 node scripts/native-test.mjs --host-skills，禁止挂载真实个人技能目录。验收范围按 docs/compatibility.md 记录。保留 Windows 桌面旧路径联接，不能复制出第二棵源码。

- 插件只依赖宿主公开 API、声明的共享模块和自身资源。禁止从 `zhixun-desktop`、`zhixun-web/zhixun/src` 或旧 `plugin-project` 源码目录相对导入；运行代码不写死开发机路径。
- 每个插件是 `plugins/<目录>/` 下的独立工程，沿用旧 `plugin-project` 的 `package.json`、`cordis.patch.yml`、`src/`、`scripts/build.mjs`、`tests/`、`README.md` 结构。包名、插件 ID、主面板 ID 与目录名保持稳定对应。
- 每个插件明确声明并验证支持的宿主、DSH 版本、桌面版本和 Web 版本。客户端插件与带 Host 服务的插件分别验收；未在真实 Web 宿主运行前不得标记支持 Web。兼容证据写入 `docs/compatibility.md`。
- 纯浏览器 `zhixun.web` 静态工作台暂留 `zhixun-web`。只有经方案明确迁入的公共插件源码才放到本仓。
- 现有 `zhixun-desktop/plugin-project/` 是尚未迁移插件的唯一源码位置。迁移一个插件时，旧源码、预装清单和构建入口在同一次交付中切换，不保留两份可发布副本。
- 运行时零公网依赖，离线归档自包含；工作台内 MCP 关闭，凭据、用户数据、验收样本和生成制品不提交。保留许可证、第三方声明和离线依赖锁定。
- 按智询流程开发，仅在用户明确要求时使用 Superpowers。先写能复现或证伪的测试，再实现并复验。功能交付同步需求、设计或验收说明。区分设计、实现、验收和发布状态，不把构建成功或本机预览通过写成正式发布。

- zx-office 从 0.30.17 起只从插件内的 engine 和 third-party 构建。首次在已配备离线输入的插件目录执行 npm.cmd run setup:engine。禁止从其他工程的 node_modules、旧引擎产物和研究目录构建。宿主源码仅供联测。更新冻结组件同时评审 third-party/sources.json 和许可，企业模板及验收样本留在本地。见 plugins/zx-office/docs/architecture/OFFICE-INDEPENDENT.md。
