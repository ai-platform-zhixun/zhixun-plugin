# 接入新的 Word 专项

从[模板开发指南](../../../docs/word/WORD-TEMPLATE-DEVELOPMENT.md)确认文种、员工实际操作、材料边界和审议要求。先写一条能区分合格稿和错误稿的业务判断，再整理模板字段。现有[开源准入专项](open-source-review/README.md)可作为字段样例。

## 最小接入范围

在本目录新建由小写英文、数字和短横线组成的子目录，目录名即 `--template` 的值。工具按 `*/专项.json` 发现专项。未准备完成时最后再放入该文件。无需更改默认专项、脚本或通用样本。

| 文件 | 最少需要准备的内容 |
|---|---|
| [专项.json](open-source-review/专项.json) | name、default_case、default_prompt、desktop。desktop.anchor 选母版及成稿都存在的唯一正文短语，field 为可独立替换的占位原文，replacement 为合成替换值，instruction 为结构保留要求 |
| [数据/模板.json](open-source-review/数据/模板.json) | template 为相对插件根目录的中性 DOCX 路径，sha256 为小写文件摘要，title 为固定标题文字，chapters 按正文顺序列出固定标题。无固定章节时填空数组。附录、表格可省略 |
| [数据/材料](open-source-review/数据/材料) | 每份合成材料一个 UTF-8 TXT，文件名去掉扩展名后用作材料编号。准备原值、补件、适用范围及不可推断事项 |
| [数据/路径.jsonl](open-source-review/数据/路径.jsonl) | 每行一条独立任务，含 id、split、turns。首轮必须提供材料。每轮写明 request、materials 和 mode。默认从 write 整篇起草开始 |
| [数据/评审/路径.jsonl](open-source-review/数据/评审/路径.jsonl) | 每轮至少一条业务判据，含唯一 id、case、从 1 开始的 turn、topic、check、expected、fail。用材料中的事实和结果定义合格与失败，允许等义表述 |
| [指令](open-source-review/指令) | 写作-v1.txt 给写作方，评审.txt 只给评审方。通用写作与评审指令由工具分别合并。后续版本另存 v2、v3，保留原版 |

在插件目录中读取实际母版文件的 SHA-256 摘要。仅使用中性模板与虚构材料。不能把单位原文件、真实姓名、历史记录、模型凭据或标准答案带入写作指令。

## 按实际能力扩展

- **模板结构**。有表格时，tables 存每张表的首格文字，columns 存物理列数，min_rows 含表头。三组等长，默认检查矩形原生表。可用 heading_order 增加修订页等固定标题，placeholder_pattern 标明待替换提示，optional_rows_from 指定可整行留空的起始行。标题变化、合并单元格或特殊控件若无法按现有规则定位，应先补对应解析和人工证据要求。
- **分段和局部写作**。section 通过 scene 对应 blocks，配合 paragraph_blocks、table_blocks 列出正文 XML 节点位置。row 通过 scene 对应 row_scope，指定 table、row、columns。表号从 1 开始，XML 节点、行、列从 0 开始。review 只核对意见与原稿未变化。必要时用 seed 和[已有稿数据](open-source-review/数据/已有稿.json)初始化固定错稿，seed_headers 定义要修改的表头。
- **业务异常**。场景.jsonl 和评审/异常.jsonl 登记人工操作及异常判据。写作.jsonl 和评审/核稿.jsonl 可补充其他写作任务。所有数据均在本专项的数据目录。工作台.jsonl 只按 W 编号提供 source 和 focus，不复制通用操作步骤。未指定时使用[中性样本](../common/材料.md)。
- **编号和隔离**。任务与规则编号用大写字母开头，可含数字、短横线及下划线。W、G、U、X、Z 留给通用项。每条写作路径独立启动。split 取 dev 或 holdout，留出材料列入 holdout_materials，开发任务不得使用。需要时用 required 固定场景、数量及轮次，用 material_sequence 约束补件顺序。
- **回归**。在同一专项下按[执行说明](../evaluator/执行与复评.md)登记成稿和交付证据。第二套专项接入后，完成 X01 至 X03，操作记录填另一套专项的目录名 peer。跨模板只比较各自版本的变化。

- **员工试点**。在专项配置的 audit 中选 quick、pilot 写作任务及 pilotOps 现场记录。targets 将路径映射到相关操作。缺料时允许暂留空位的任务列入 partial_cases，评审仍须逐项说明缺口。评审规则可用 from_scene 或 from_exception 引用本专项唯一的场景判据。授权范围单独由当轮模式与母版地址决定。新专项若有专用附件工具，在 desktop 中明确工具名及验证要求。不要沿用其他业务的判断。
- **留出与校准**。至少准备独立于主案例的未经调试材料，核稿前用[校准片段](../common/校准样本.md)统一理解 0 至 3 分。内网试点不需要外部模型、在线文档或员工自行安装依赖。

新增专项无需复制开源准入的六章、表格、轮数、材料编号、风险判定或具体建议。新模板如无对应行为，就按实际文种选取路径。
