# 独立内核与构建

2026-12-23，P07、P09、U01。用户已确认唯一内核及双端行为保持。沿用 [双端需求](OFFICE-DUAL-RUNTIME-PRD.md) 和 [双端验收](SHARED-PACKAGES.md)。本轮覆盖旧文档中对外部源码目录的构建要求。

## 需求与评审

- P0 开发者在没有其他仓库的目录中使用锁定工具和有权使用的模板，一次构建桌面、Web 和 Linux 服务。没有隐式下载或读取研究目录。缺输入时报告具体原因，恢复后重新构建，已有候选保留。
- P0 员工继续在一个宿主独立使用三类编辑器。对照迁移前后共享资源，复验手工修改、另存、重开、恢复、模拟模型写入和错误包拒绝。保留模型选择、文件权限、撤权与会话边界。不能修改正式预装或生产数据。
- P0 来源和许可可查。仅引入可分发的必要开源模块，不提交研究工作区、企业模板、工具缓存、生成包、样本、凭据或企业版目录。归档不得含本机路径。
- 开发投入以需要的外部源码检出数量和手工拷贝步骤衡量。目标为零外部源码检出。没有实测的节时收益。打印、升级底座、正式发布、多租户和新 UI 不在本轮。

## 设计

使用一套 engine 工作区，基点为社区 Web PR 加 KnowWork 五份补丁 c5fe480，保留版本及来源记录。只移入现用官方扩展和 KnowWork 工具、SheetJS 及 MIT 许可的宿主界面片段。整库镜像会引入第二套产品及非必要资源，子模块仍要求额外检出，均不采用。把生成的 Web 预加载改为从源码生成。现有智询转换规则继续在本工程运行，避免一次重写编辑器行为。

员工层沿用原有界面，专业业务层由插件维护编辑和文件格式，智能执行层继续走宿主模型，治理层继续由宿主鉴权和撤权。产品运行只使用安装包、声明的宿主接口和配套服务。实际宿主联测可单独使用宿主工程。企业模板和工具链作为受控输入。双端版本一起递增，清单绑定同一批源码。若校验失败保留上一代，禁止拼包。

## 离线构建

只取 zhixun-plugin，进入 plugins/zx-office。Windows x64 需 Node 24.22.2、npm、PowerShell 7、tar、Rust stable MSVC 与 Windows SDK。Ubuntu WSL 需 Node 24、Rust stable 和链接器。Rust 工具位置见 scripts/xlsx-build.mjs。ZX_WSL_DISTRO 可选本机发行版。

1. 配备 engine/package-lock.json 对应的 npm 缓存和 runtime/sheets-vendor 或已填充的双端 Cargo 缓存。首次或依赖锁变化后执行 `npm.cmd run setup:engine` 重建 engine/node_modules。安装时禁用生命周期脚本，避免隐式获取 Electron。
2. 经授权的材料包按原目录放置于 src/skills/committee-minutes/assets、src/templates/open-source-review、src/templates/group-report/template.potx。最后一项允许用 ZX_OFFICE_GROUP_TEMPLATE 指定同一摘要的文件。企业资料不随 Git 分发。
3. `npm.cmd run pack:all` 产生 release 下的桌面 tgz、Web tgz、Linux x64 tar.gz 与 comparison.json。先核对归档摘要再分发。桌面使用自身引擎，Web 先部署同版本服务再装插件，宿主版本见[配套说明](SHARED-PACKAGES.md)。
4. `node --test tests/independent-engine.test.mjs tests/pack-inputs.test.mjs` 核对源码归属和输入变化。构建后执行 `npm.cmd test`。双端联测另需两种宿主开发环境、Chrome、Office、Ubuntu Electron 44.7.0、Xvfb 与 OpenSSL。Windows Electron 43.8.10 使用预配的 engine/node_modules/electron/dist 和 path.txt。重装依赖后先恢复该离线工具。合成合同可用 ZX_OFFICE_WORD_SAMPLE 指定，默认 .evidence/original.docx。原版对照实验才需 ZX_OFFICE_REFERENCE。
5. 用 `npm.cmd run verify:web`、`npm.cmd run verify:dual -- --office` 和 `node tests/xlsx-pair.mjs` 复核实际包。开发主站替身有单独验收范围。原版比较、宿主联测、用户样本和生产授权均不参与打包。

## 维护边界

| 原位置 | 现行位置 | 维护内容 |
| --- | --- | --- |
| GenOffice-KW | engine/apps、engine/packages、engine/tools | 单内核、同一 Cargo.lock、从源码生成浏览器预加载 |
| GenOffice fa5b3a0 | third-party/genoffice | 十个模块、三个功能区文件、四个 PPT 草稿来源，无第二个可启动产品 |
| KnowWork 9a8ccef | third-party/knowwork | Python 校验工具、技能及许可 |
| 桌面宿主 | third-party/dsh、zustand、immer | 模型选择、输入栏和主题所用片段，保留 MIT 许可，运行仍须宿主授权 |
| Web 工程 | third-party/sheetjs | 0.20.3 浏览器模块、测试入口及许可 |

third-party/sources.json 记录原始版本和冻结文件摘要。修改冻结输入需评审源码差异、版本及许可，同步摘要后重打双包。engine 可直接维护，baseline.txt 记录上游起点，实际内容由 comparison.json 的 inputSha256 绑定。npm 工作区链接与再生成的预加载、声明文件不纳入源码摘要。原内核 ee、历史及开发缓存均未迁入。
