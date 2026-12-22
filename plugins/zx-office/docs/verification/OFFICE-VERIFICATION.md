# 办公插件运行架构验收记录

配套[运行架构与实施方案](../architecture/OFFICE-ARCHITECTURE.md)。本轮使用隔离桌面候选 zx-office 0.32.911 和修正后的离线插件 0.32.912、Node.js 24.22.2、Windows x64、本地锁定依赖和中性合成样本。正式清单和日常预览保持原样。

## 构建与自动化

| 项目 | 本轮证据 |
| --- | --- |
| 引擎 | docs、sheets、slides、shell 均离线编译。未修改 GenOffice 和 KnowWork 参考仓库 |
| 离线插件 | zx-office-0.32.911.tgz，41,415,191 字节，818 个文件。归档逐项对比通过。SHA-256 为 b1b94f50526986cda177597eeda7f0387bfea03c037b557c7120a43c21b72149 |
| 源码单元与集成测试 | 工作目录和隔离候选首轮各 116 项通过。并行开发继续补充测试后，工作目录两次复验分别为 119 项、124 项通过。新增 12 项覆盖目录、摘要、退订、模板误认、异步撤权、读写边界、重放、回执与跨轮隔离 |
| 类型检查 | 新增运行策略、目录、技能装载、消息桥与模板识别相关 TypeScript 模块严格检查通过。桌面构建 10 道检查通过 |

## 原生引擎和模拟模型

这些验证启动实际编辑器。模拟响应仅用于构造明确的工具调用和异常，不计作真实模型写作质量。

| 场景 | 实测 |
| --- | --- |
| 三端按需加载 | 正文只在需要后进入当轮系统提示，模型消息无规则正文。伪造工具被拒，回复声称“已修改并保存文档”时显示未收到修改回执。每端观测到两次分派、一次错误、零次修改 |
| 三端菜单 | 1040 像素深色与 1410 像素浅色均验证搜索入口、启停、手选、提示与共享技能。普通 Word 目录无两套专属技能 |
| 纪要 | 正确模板加载标准和例外，关闭后零次。手选审阅与模板规则各出现一次。手填 20 人、保存、重开及母版和另存稿结构检查通过 |
| 自己写与核对 | 输入不触发模型。拖入材料不改正文。模拟越权替换、批注、格式工具遭拒。仅提案不能形成决议。手改原句使建议失效。模拟另一窗口停用手选规则，未触发菜单更新事件时，旧建议仍被阻止写回。恢复后重新核对、采用、一次撤销、另存重开以及原件哈希检查通过 |
| Word 选区 | 越界工具拒绝，选区内替换、校对定位及忽略、同义词和排版反馈通过 |
| 开源评估 | 初次等待引擎就绪超过 14 秒。复验单独记录耗时，预览后约 2.9 秒可用。封面和 9 页预览、13 张可编辑表、修改、另存、重开和新副本通过。新建时有评估技能，切到空白后消失，重开后恢复，均无纪要技能 |
| Excel | 插行后公式范围跟随，保存重开。人工把 B4 改为 7 后，迟到的 99 未覆盖。另测已应用计划的标记、定位和撤销 |
| PPT | 原测试使用失效选择器。改为检查当前画布及缩略图的测试标识。干净页面无额外审校调用，故意重叠页面触发受限审校。大纲失败、停止和短大纲重试另行回放通过。新增页、对象定位、撤销、人工改备注后阻止旧回滚、保存重开均通过 |

## 外部 Office 验证

以只读方式打开本轮生成的合成文件，编辑测试只在内存执行，关闭时不保存。三份文件打开前后的 SHA-256 一致。

- Microsoft Word 16.0 打开核对后另存的纪要，2 页 12 段，原句、相邻文字和待填字段符合预期。
- Microsoft Excel 16.0 重算 D5 的 SUM(D2:D4) 为 85。B4 改为 4 后重算为 105。另一个跨表 SUMIFS 样本重算得到 170 和 100，修改输入后为 190 和 100，原生图表同步变化。
- Microsoft PowerPoint 打开干净样本共 3 页，末页 2 个文本形状，改写标题后读回一致。

## 复验入口

在本插件独立候选目录中使用与候选版本匹配的两个原生程序和现有离线缓存。脚本依赖锁定参考工程。真实模型仅用于隔离的获准环境和中性样本。

```powershell
npm.cmd run engine
npm.cmd run build
npm.cmd test
npm.cmd run pack:offline
node scripts/native-test.mjs --skills --demand --run-policy
node scripts/native-test.mjs --skills --demand --run-policy --sheets
node scripts/native-test.mjs --skills --demand --run-policy --slides
node scripts/native-test.mjs --skills --hints
node scripts/native-test.mjs --skills --hints --sheets
node scripts/native-test.mjs --skills --hints --slides
node scripts/home-test.mjs --committee
node scripts/home-test.mjs --open-source-review
node scripts/home-test.mjs --word-evidence
node scripts/native-test.mjs --proof
node scripts/native-test.mjs --sheets --rapid --conflict --review-edits
node scripts/native-test.mjs --sheets --analysis
node scripts/native-test.mjs --slides --progress
node scripts/native-test.mjs --slides --review-edits
node scripts/native-test.mjs --slides
```

## Windows 隔离候选与真实模型

使用本地未签名候选程序 DCE SUPER HARNESS.exe，SHA-256 为 e3958ef8fe82edc9bcd7c49d4809fe0475c77591d236daa949643ffea1bce226。候选由本轮独立目录装配，正式预装未变。包内技能加载、DOCX、XLSX、PPTX 转 PDF、图像渲染、转换与重算自检通过。每轮使用独立用户目录、获准的 MiMo 和合成材料。候选对应运行架构提交 0b62fba6 的功能范围，后续并行开发不计入本次安装包验收。

**纪要整稿。** 通过两次原生选择器自动代选 A 和 B，未自动发起生成。一条指令后，正文区分了项目组申请的 5 个系统与主持人仅同意在测试环境验证的 2 个系统，保留未知字段，没有批准生产。撤销、重做、另存、切到空白、最近文件重开、恢复两份附件均通过。保存稿 SHA-256 为 63de34f1db1735898ea9c50c084dcfbab79f9870f7fd91dc5fde4633cc5b0757。Word 16.0 用只读方式重开，2 页、12 段，结构抽查通过。

**编辑边界。** 严格选区零附件读取。允许参考材料后只向模型开放选区替换，实际改写半句，前后文字不变，一次撤销恢复。移除转录后下一问只带上会材料，修改测试附件副本后在调用模型前被拒。原始 A、B 摘要不变。

**人工主笔。** 员工输入模拟正文后未主动调用模型，拖入附件不改正文。单独提供报告时，建议指出申请不能证明批准，没有“采用”入口。补入转录后，建议定位至报告第 3 段和转录第 4 行。忽略时原文不变，收起助手并手选审阅规则后可采用，撤销、重做、另存、重开、Word 16.0 只读检查均通过。核对稿 SHA-256 为 c3a15920b9fb319bda6276e0aa4e32516c006fdc7033435cfe434a1f78100ad1。

**性能观察。** 上述三次单句核对从点击到出现结果分别为 76.605 秒、8.674 秒和 5.586 秒。各场景只执行一次，不能用这些记录推断常态响应时间或归因于材料多少。第一次已明显打断编辑。扩面前应单列响应时间验收，按材料解析、规则加载、模型首字和完整答复分段计时，并验证取消后继续手写。

**三端连续使用。** 同一隔离客户端从 Excel、PPT 切换到 Word 再返回，未保存编辑、选区与页码保留。Excel 真实模型修改后合计 120，历史和最近文件重开通过。PPT 新增页、备注、另存、原件保留与最近重开通过。Word 移动光标后续写完成，另存重开通过。检查三端会话隔离和历史记录。所测编辑器框架未观测到非本机 HTTP 请求，模型经宿主调用。

**PPT 专用命令。** 另在原生编辑器接入真实模型。审校耗时 35 秒，指出计划 100、实际 80 与所写完成率 90% 矛盾，正文和第二页不变。美化耗时 185 秒，仅第一页变化，另存重开通过。PowerPoint 检查两页共 7 个可编辑文本形状，自动布局检查为 0 项异常，原件摘要未变。耗时为当次界面记录。

## Excel 真实模型复测与修正版

在 0.32.911 的原生编辑器测试中，新增一行后合计为 85。模型把 B4 从 3 改成 4，表内 D4 为 80，D5 为 105，回复却称 D5 等于 90。此前仅断言文件内容会漏掉该错误。

0.32.912 保留其他编辑器，重建 Excel 引擎和插件。写入后只呈现工作簿实读且可显示的数值。本例仅改动 B4，回复明确 B4 = 4，不推断 D5，不声称已保存。复测同时断言界面答复、公式、合计和重开。Excel 16.0 以只读方式打开另存件，D5 公式为 `=SUM(D2:D4)`，合计 105。内存中将 B4 改为 5 后合计变为 125，关闭未保存，文件 SHA-256 保持 e1b7c3ee7f81f9406f46022cc182327a6a46af10cf1cd03b41c9812021a14630。

- 隔离插件 118 项测试通过，含 2 项新增回读用例。开发目录含并行功能，复验当时 132 项全部通过，两个目录指定模块的严格类型检查通过。
- 三端各自复测只读、伪造写入、按需规则、终态回执。纪要保存和重开、Excel 快速操作、人工修改与迟到写入的冲突、撤销和跨表公式及图表检查通过。
- 离线包 zx-office-0.32.912.tgz 共 41,416,146 字节，818 个文件，解包逐文件核对通过。SHA-256 为 4f708ed5e6f4b24711459cc6922cb3ffd1a171fe24971393f9c9a87bc34df323。此包在 Windows 原生编辑器完成复验，尚未装入新一轮桌面安装程序。不要将 0.32.911 安装程序用于验证回读修正。
- 合成样本与实测日志保存在本机插件目录下的 `.evidence/office-runtime-032911` 和 `.evidence/office-runtime-032912`。日志中指向已清理的临时路径按同名文件查找。

真实模型复验使用已配置测试凭据的隔离环境。桌面测试先将 ZX_OFFICE_TEST_DIR 和 ZX_OFFICE_TEST_SHA256 指向已核对的候选安装目录及其程序摘要。分开执行以下命令。

```powershell
node scripts/desktop-test.mjs --integrated --live --word-draft
node scripts/desktop-test.mjs --integrated --live --word-evidence
node scripts/desktop-test.mjs --integrated --live --sheets --slides --drawer --complete-writing
node scripts/native-test.mjs --slides --ppt-actions --live
node scripts/native-test.mjs --sheets --live
```

## 使用限制

本次不估计长文稳定率。模板结构和内容依据需要独立验收。选取文件时使用系统对话框自动代选，未验证纯人工路径。未覆盖企业生产网络、真实员工权限、真实会议内容、签发审批与长期运行。个人技能不能提供程序执行权限。
