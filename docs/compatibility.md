# 智询公共插件兼容矩阵

P15 · K197 K200 · 1.0.72。员工画像基于本次会话可见的七维结果进行拟真对话。20 个推荐问题按用人决策分组。问题、图表和建议共用一份记录，盘点和调配保留原部门视角。沿用 DSH 0.3.0-rc.2 的会话插槽与独立输入框。无新增模型、网络、数据库、依赖或人员读写权限。独立 Electron 和合成样例离线浏览器已验证，生产 Web 和 Linux 分开验收。

P15 · 1.0.71 · 延续 1.0.69 员工测评与 1.0.70 知识库三维试算。部门重点工作在洞察页展示长期方向、近期事项及所需技能，按本次工作台、单位、部门和年度隔离。复用 RC2 现有只读汇总及宿主入口，无新增接口与依赖。Windows 与 Web、Linux 分开验收。


P15 · 1.0.69 · Windows RC2、React 18 兼容的员工性格特点。沿用原本机单人权限和 DuckDB 只读服务，可选 E44 模拟五因素。未加跨台依赖、登录、网络和写回能力。独立 Electron 核对五档宽度、分组评价、标签、汇报、换人和无反馈。verify-personality.py 和 verify-local-book.py 核对合成范围、受限名册与缺库降级。桌面预装由 F305 固定插件提交和摘要，Web 和 Linux 生产待验。

P15 · 1.0.68 · 基于 1.0.67 修正职级与新老员工搭配弹窗的人员配置判断。合入 1.0.65 员工七维与 1.0.66 部门配置、组织能力和运行研判。三卡直达全宽正文，年度重点工作与月度验收分列。RC2 主机、React 18、DuckDB 只读、独立安装和权限不变。Windows 验收与 Web、Linux 分开记录。

P15 · 1.0.65 · 员工画像七维与同岗参照，现岗履职与历年绩效区分，汇报和对话共用选人依据。延续 RC2、React 18 与本机只读 DuckDB。沿用原接口和权限，数图无需安装。Web 与 Linux 待验。

P15 · 1.0.64 · 组织研判按层级分析并给出建议，职级试算与追问共用部门标准。沿用只读数据，独立 Electron 已核验。Web 与 Linux 待验。

P15 · 1.0.63 · 智询洞察统一使用本地标识，结构卡按整段结论居中。Windows RC2 独立 Electron 已验证四档宽度和深浅主题。宿主接口、数据权限与安装依赖不变，Web 与 Linux 待验。

P15 · 1.0.62 · 知识管理支持飞创公司 17 个部门的快捷配置、岗位 JD、按部门试算和标签规则。Windows RC2 开发预览使用本地汇总和会话设置。人力知识库沿用原 AI 分析引擎，直达标签总览。「语料管理」提供来源、字段及集团岗位查询。标签规则和本机数据边界不变。欢迎页组织选择默认显示结构图，左侧导航仍可选。RC2 开发预览沿用 H089 H091 的本机读取和照片授权。组织花名册使用左侧单位、部门导航，旧版筛选控件已退役。飞创、飞泰、研究中心及行政服务公司的名册及员工画像复用两款默认头像，真实照片仍按页读取。飞泰 8 部门。验证见 [人力画像](../plugins/zx-hr-profile/docs/portrait-v2.md)。独立插件与综合桌面共用 data/engine。Web 生产待验。

2026-12-28 · 智询桌面 0.3.0-rc.2 的 A02 / A04 / P01 在宿主提供「文档工作台」「人力工作台」独立入口。公共插件先同步验收定位，再由桌面装配，详见桌面 `docs/zhixun-alignment/desktop-home.zh.md`。本次仅改桌面验收脚本和说明，保留旧包复验路径。插件归档、业务数据、Web 和授权范围无变化。

状态基线：2026-12-23。以下结果只覆盖已列明的宿主与场景。

| 插件 | 版本 | 桌面版 | Web 版 | DSH | 支持宿主 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| zx-hr-profile | 1.0.53 | Windows RC2 独立 Electron、合成月报、综合候选及菜单 1 通过。左选飞创公司，右侧进入智能产品部。组织结构与人员配置双卡，原大图标、画像对话和智能生成中组件 | 未验 | 0.3.0-rc.2 | Windows 默认开发预览，未发布。1.0.54 仍为独立入口 | [P15、K197、K199、K200、H089、H091](../plugins/zx-hr-profile/docs/portrait-v2.md) · 插件 57249d6，桌面 5068a02bd，integrated-ppN5Kk，SHA-256 03a8b44ed085f748366943f695bc434f1de81037fd727a598685eff32b22eba8 |
| zx-hr-profile | 1.0.49 | Windows RC2 独立 Electron、55 表合成月报、综合候选及默认菜单 1 通过。人员队伍、运行情况、重点工作与综合洞察，逐级核对岗位错配和排期 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 | [P15、K197、K199、K200、H089、H091](../plugins/zx-hr-profile/docs/portrait-v2.md) · 插件 b3d99f8、1b33d82，桌面 96e806b54，integrated-FiyeL3。1.0.50 至 1.0.52 的独立预览另计 |
| zx-hr-profile | 1.0.47 | Windows RC2 独立窗口、综合候选及默认菜单 1 验收。组织三卡和主题导航联动，年度规划样本按直属层级下钻 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 | [P15、K197、K200](../plugins/zx-hr-profile/docs/portrait-v2.md) · 插件 4e77fe7、回归 3bf1860、桌面 be6a502af，integrated-q6QIdV |
| zx-hr-profile | 1.0.46 | Windows RC2 综合候选先行验收。智能产品部年度规划、实际经办及接续下钻，未单独切换默认入口 | 未验 | 0.3.0-rc.2 | Windows 开发候选，未发布 | [P15、K199、H091](../plugins/zx-hr-profile/docs/portrait-v2.md) · 插件 a69fe36、桌面记录 be6a502af，integrated-OzzQWL |
| zx-hr-profile | 1.0.45 | Windows RC2 光影入口，独立窗口、综合候选与默认菜单 1 实测，沿用 1.0.44 的组织四维和员工七维 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 | [P15、K197、K198](../plugins/zx-hr-profile/docs/portrait-v2.md) · 插件 88e14b9、桌面 76c49a947，integrated-vIckoJ |
| zx-hr-profile | 1.0.44 | Windows RC2 组织三卡和直属一级对比，月度演示库单独只读，菜单 1 实测 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 | [P15、K200](../plugins/zx-hr-profile/docs/portrait-v2.md) · 插件 36e33c4、桌面 165dc8521，integrated-zaBpvW |
| zx-hr-profile | 1.0.24 | RC2 员工第三维为 360评价，六项雷达、角色对照、标签与九维解读，原有图表保留 | 未验 | 0.3.0-rc.2 | Windows 开发候选，未发布 |
| zx-hr-profile | 1.0.22 | Windows RC2 组织四维和员工五维用墨蓝强调关键判断和数据，区分个人贡献与团队交付，保留 1.0.21 共享来源与紧凑原图 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 |
| zx-hr-profile | 1.0.20 | Windows RC2 组织四维和员工五维保留原图表，按业务直达，标签同义同色，综合与子维度判断、按需依据 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 |
| zx-hr-profile | 1.0.14 | Windows RC2 组织和员工洞察分层阅读，保留五维员工内容、对话和九维看板，点击维度总标题页内直达 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 |
| zx-hr-profile | 1.0.13 | Windows RC2 员工五维洞察，学历、任职、资质、年度绩效和投入同源，保留九维看板与智询对话 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 | [P15、K200](../plugins/zx-hr-profile/docs/insight-page.md) |
| zx-hr-profile | 1.0.11 | Windows RC2 智询洞察恢复对话栏和工作台标识。组织四维、员工五维接回原数据看板，指定 V1.3 批次保留同期判断与记录 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 | [P15、K200](../plugins/zx-hr-profile/docs/insight-page.md) |
| zx-hr-profile | 1.0.7 | Windows RC2 Electron 独立验收，分点综合评价、四维与五维同源切换和独立情景演示 | 未验 | 0.3.0-rc.2 | Windows 开发预览，未发布 | [P15、K200](../plugins/zx-hr-profile/docs/insight-page.md) |
| zx-hr-profile | 0.1.37-portraits.4 | 男、女通用头像与六张照片，037 连接器 | 未验 | 0.3.0-rc.2 | Windows 开发演示，未发布 | [P15、K197](../plugins/zx-hr-profile/docs/portraits.md) |
| zx-hr-profile | 0.1.37 | 分层组织对照和双视角技能，037 连接器 | 未验 | 0.3.0-rc.2 | Windows 独立候选，未发布 | [P15、K197、H089 至 H091](../plugins/zx-hr-profile/docs/reading-037.md) |
| zx-hr-profile | 0.1.36 | 分层画像与固定快照，036 连接器 | 未验 | 0.3.0-rc.2 | Windows 独立候选，未发布 | [P15、K197、H089 至 H091](../plugins/zx-hr-profile/docs/layered-036.md) |
| zx-hr-profile | 0.1.36-advisory.1 | 建议式解读与输出校验，基于 0.1.35 | 未验 | 0.3.0-rc.2 | Windows 独立候选，未发布 | [P15、K197、H090](../plugins/zx-hr-profile/docs/advisory-readings.md) |
| zx-hr-profile | 0.1.34 | 九维解读 27 组参考案例与包内校验 | 未验 | 0.3.0-rc.2 | Windows 独立候选，未发布 | [P15、K197、H090](../plugins/zx-hr-profile/docs/reading-examples.md) |
| zx-hr-profile | 0.1.33 | 解读专用技能、包内校验与调用复验 | 未验 | 0.3.0-rc.2 | Windows 独立候选，未发布 | [P15、K197、H090](../plugins/zx-hr-profile/docs/skill-routing.md) |
| zx-hr-profile | 0.1.31 | 九维技能、任务分工与项目阶段、交叉人数和工作日校正 | 未验 | 0.3.0-rc.2 | Windows 拟真版，未发布 | [P15、K197、H090、H091](../plugins/zx-hr-profile/docs/methods-031.md) |
| zx-hr-profile | 0.1.30 | 主职累计、项目与培训、九维证据解读， 桌面紧凑字号、首屏预取、智询加载、九维画像和传统看板 | 不涉及 | 0.3.0-rc.2 | Windows 拟真版，未发布 | [P15、K197、H090、H091](../plugins/zx-hr-profile/docs/reading-030.md) |
| zx-hr-profile | 0.1.22 | 九维计算、区域解读、方法重算与成果导出 | 不涉及 | 0.3.0-rc.2 | Windows 拟真版，未发布 | [P15、K197、H090、H091](../plugins/zx-hr-profile/docs/dimension-exploration.md) |
| zx-hr-profile | 0.1.21 | 工时动态计算、图形与单排工具栏 | 不涉及 | 0.3.0-rc.2 | Windows 拟真版，未发布 | [P15、K197、H090、H091](../plugins/zx-hr-profile/docs/hour-exploration.md) |
| zx-hr-profile | 0.1.17 | 员工概览、成长轨迹、分项解读与依据 | 不涉及 | 0.3.0-rc.2 | Windows 拟真版，未发布 | [P15、K197、H090、H091](../plugins/zx-hr-profile/docs/employee-story.md) |
| zx-hr-profile | 0.1.16 | 模型切换、按证据生成、应用分析画布 | 不涉及 | 0.3.0-rc.2 | Windows 拟真版，未发布 | [P15、K197、H090、H091](../plugins/zx-hr-profile/docs/generation.md) |
| zx-hr-profile | 0.1.15 | 概览、组织图、部门名册与逐人工时 | 不涉及 | 0.3.0-rc.2 | 独立 Electron 双主题，本机虚拟数据，未发布 | [P15、K197、H091](../plugins/zx-hr-profile/docs/portrait.md) |
| zx-hr-profile | 0.1.14 | 九维专属工具栏、分区解读与对话换图 | 不涉及 | 0.3.0-rc.2 | Windows 开发预览，综合包验收见桌面台账，未发布 | [P15、K197](../plugins/zx-hr-profile/docs/regions.md) |
| zx-hr-profile | 0.1.13 | 九维智能画布、员工查找、交集和专题复算 | 不涉及 | 0.3.0-rc.2 | Windows 虚拟快照，综合包验收见桌面台账，未发布 | [P15、H091](../plugins/zx-hr-profile/docs/studio.md) |
| zx-hr-profile | 0.1.12 | 组织画像十张子画布、定向追问和可选模型语义识别 | 不涉及 | 0.3.0-rc.2 | Windows 独立桌面双主题及合成模型验证，综合包验收见桌面台账，未发布 | [P15、H090](../plugins/zx-hr-profile/docs/canvas.md) |
| zx-hr-profile | 0.1.11 | WeKnora 本机快照组织四维、三级范围、工时六态 | 不涉及 | 0.3.0-rc.2 | Windows 八插件候选实测，个人演示保持独立，未发布 | [P15、H089](../plugins/zx-hr-profile/docs/weknora.md) |
| zx-hr-profile | 0.1.10 | 组织工时投入六态，联动智询和本机专题 | 不涉及 | 0.3.0-rc.2 | Windows 八插件开发预览已验证，未向员工发布 | [P15、K197](../plugins/zx-hr-profile/docs/hours.md) |
| zx-hr-profile | 0.1.9 | 左侧智询与图表联动，支持逐字和立即显示 | 不涉及 | 0.3.0-rc.2 | Windows 综合候选已验证，未向员工发布 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.8 | 九维概览图表、原地解读与详情跳转 | 不涉及 | 0.3.0-rc.2 | Windows Electron 独立验证，未更新综合包 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.7 | 概览、九维下钻、全文与逐日打卡 | 不涉及 | 0.3.0-rc.2 | Windows Electron 独立验证，未更新综合包 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.6 | 九维常用问题、追问与图表联动 | 不涉及 | 0.3.0-rc.2 | Windows Electron 独立验证，未更新综合包 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.5 | 画布导航、分维度分析与传统看板开关 | 不涉及 | 0.3.0-rc.2 | Windows Electron 独立验证，未更新综合包 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.4 | 员工与组织资料分组、等高与窄窗摘要 | 不涉及 | 0.3.0-rc.2 | Windows Electron 独立验证，未更新综合包 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.3 | Word 双排功能区、智询问答、资料与画布、无 AI 看板 | 不涉及 | 0.3.0-rc.2 | Windows Electron 独立验证，未更新综合包 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.2 | Electron 双主题分卡与单行功能区 | 不涉及 | 0.3.0-rc.2 | 独立窗口已验证，未更新综合包 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.1 | 单击直达、智询侧栏与功能区 | 不涉及 | 0.3.0-rc.2 | Windows x64，未发布 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-hr-profile | 0.1.0 | 独立候选，配套抽屉 0.1.14 | 不涉及 | 0.3.0-rc.2 | Windows x64，未发布 | [P15](../plugins/zx-hr-profile/docs/plan.md) |
| zx-office | 0.30.45 | 桌面预装不变 | 主聊引用与独立 Word 精修 | DSH 0.3.0-rc.2 | Windows Web 开发验收，双端待验，未发布 | [P07 K212 K215 H096 H098](../plugins/zx-office/docs/verification/WORD-COWRITE-045.md) | 桌面预装不变 | 主聊天和 Word 等待反馈 | DSH 0.3.0-rc.2 | Windows Web 本机验收，双端待验，未发布 | [P07 K212 K215 H096 H098](../plugins/zx-office/docs/verification/OFFICE-WAIT-044.md) |
| zx-office | 0.30.38 | 保留桌面入口和预装版本 | Windows Web 文件区、同名文件识别、Excel 保存后恢复输入 | DSH 0.3.0-rc.2 | 本机首装及 0.30.37 升降级、员工文件读写通过，未发布 | [P07 K213 K215 H096](../plugins/zx-office/docs/verification/OFFICE-WEB-USER.md) |
| zx-office | 0.30.35 ↔ 0.30.37 单包 | 沿用原桌面包，未改预装 | Windows x64 Web 静态发布物、配套服务与引擎一并登记，集团管理员切换 | DSH 0.3.0-rc.2 | Windows 本机单员工三类文件保存、升级、回退、重启通过，未发布 | [P07 K213 H096](../plugins/zx-office/docs/verification/OFFICE-WINDOWS-INSTALL.md) |
| zx-office | 0.30.35 开发候选 | 沿用原生载入和保存 | 正式主站，流式表格、公式写回与 Word 环绕检查 | DSH 0.3.0-rc.2 | Windows 单核复核，未发布 | [P07 K215 H098](../plugins/zx-office/docs/architecture/HOST-SUITE.md) |
| zx-office | 0.30.33 开发候选 | 沿用原生文件与打印入口 | 正式主站、Java 文件区、员工模型、三类材料和输出 | DSH 0.3.0-rc.2 | Windows 分项验收，未发布 | [P07 K215 H098](../plugins/zx-office/docs/architecture/HOST-SUITE.md) |
| zx-office | 0.30.18 候选 | Windows 桌面包三编辑器与 MCP 关闭 | Windows x64 登录会话和 Ubuntu WSL x64 原生引擎，离线安装、三类编辑、保存、重启、撤权和到期通过 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 简化内核和模拟 Java，完整宿主与无人值守待验，未发布 | [实测边界](../plugins/zx-office/docs/verification/SINGLE-USER-WEB.md) |
| zx-office | 0.30.17 候选 | Windows 独立构建与双包核对 | ai-web fb22d56、简化内核、模拟 Java、Ubuntu WSL，主面板与 303 个资源和上版一致 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 完整宿主待验，未发布 | [实测及差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.16 候选 | Windows 原生引擎与归档实测 | ai-web fb22d56 测试内核、模拟 Java、WSL Ubuntu，表格双端同源编译及运算核对 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 完整宿主待验，未发布 | [实测及差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.15 候选 | Windows Word 恢复取消及三类文件会话复查 | ai-web fb22d56，Chrome 159、WSL Ubuntu，三类定时恢复、关闭标签页、重启、Office 16.0 回读 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，未发布 | [实测及差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.14 候选 | Windows 原生 Word 保留改稿并重读外部文件 | ai-web fb22d56，Chrome 159、WSL Ubuntu，三类真实 Windows 文件窗口、另存和 Office 16.0 回读 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，未发布 | [实测及差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.13 候选 | Windows 原生回答转入和成果会话复查 | ai-web fb22d56，Chrome 159、WSL Ubuntu，回答全文、选段、Word 草稿和表格、演示预填。原 Java 会话仍独立 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，未发布 | [实测及差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.12 候选 | Windows 原生交付副本、保存重开、保留原会话 | ai-web af9816a，Chrome 159、WSL Ubuntu，普通和工作台聊天成果卡、工作副本、Markdown 草稿、Office 16.0 复核。未接续原 Java 对话 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，未发布 | [实测及差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.11 候选 | Windows 文件会话、成果副本和三类编辑器 | ai-web 10e1ac4，Chrome 159、WSL Ubuntu，侧栏搜索、三类会话重启回访和未保存保护 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，需配套主站，Web 普通聊天成果卡待接入，未发布 | [历史回访与实测边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.10 候选 | Windows 三类文档、Office 16.0 文件复核及原生附件 | c9d271c、Chrome 159、WSL Ubuntu，原生和模拟缺少 deflate-raw，单用户托管及独立服务 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | Chrome 86 实机及生产环境待验，未发布 | [范围及证据](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.9 候选 | Windows Excel 原生选择、比对、合并、撤销和原件保护 | c9d271c，Chrome 159、WSL Ubuntu，本机核对、公式重算、合并下载和无模型手动导入 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 无需上传源表原件，单人开发验证，未发布 | [实测及边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.8 候选 | Windows PPT 原生附件，Word 试点及三类文件回归 | c9d271c，Chrome 159、WSL Ubuntu，PPT 正文、备注和分段工具，新会话清理 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人托管模型，独立服务不启用材料，未发布 | [实测及边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.7 候选 | Windows Word 原生材料选择、侧栏传输、引用核验 | c9d271c，Chrome 159、WSL Ubuntu，TXT、DOCX 试点，选择、粘贴、拖放、正文预览、引用及撤销 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 默认关闭，独立服务禁用，未发布 | [实测及边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.6 候选 | Windows Word 启动失败预览与重开，三编辑器权限、技能与文件回归 | c9d271c，Chrome 159、WSL Ubuntu 三编辑器断线只读、未保存保护、原文件复验、撤权与到期 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，附件与主站会话入口仍有差异，未发布 | [实测及边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.5 候选 | Windows 三编辑器宿主技能、撤销、MiMo 合成写入 | c9d271c，Chrome 159、WSL Ubuntu，三组技能与桌面同序同内容，权限拒绝、文件冲突、MiMo、撤权及到期 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人合成目录，真实员工权限待验，未发布 | [实测及边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.4 候选 | Windows 原生三编辑器外部改稿、Word 另存再载入、MiMo 合成写入 | c9d271c，Chrome 159、WSL Ubuntu，外部改稿保护、另存与重载、MiMo 合成写入、撤权和到期 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，整机仍为 0.30.3，未发布 | [实测及边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.3 候选 | Windows 原生三编辑器、MiMo 合成写入、整机 81851e12 的 Word 保存重开 | release-0.0.1 c9d271c，Chrome 159、WSL Ubuntu，隔离身份撤权与到期，真实 MiMo 短句及合成工具写入、离线回归、Office 16.0 复核 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2 | 单人开发验证，未发布 | [实测及边界](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.2 候选 | Windows Electron、原生三编辑器与整机 05008235 | release-0.0.1 c9d271c，Chrome 159、WSL Ubuntu，模拟用户和模型，下载后 Office 16.0 核对 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2，错包拒绝 | 单人开发回归，未发布 | [实测及差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.1 候选 | Windows 原生三编辑器、离线安装和未签名整机 77ad166b | release-0.0.1 c9d271c，Chrome 159，WSL Ubuntu，测试身份 | 桌面 0.2.2-rc.5、Web 0.3.0-rc.2，双向错包拒绝 | 单人开发回归，未发布 | [范围和差异](../plugins/zx-office/docs/verification/SHARED-PACKAGES.md) |
| zx-office | 0.30.0 候选 | Windows 0.2.2-rc.5 未签名整机候选 c89c8840，原生三编辑器 | release-0.0.1 c9d271c，Chrome 159，WSL Ubuntu 单用户测试身份 | 桌面 0.2.2-rc.5，Web 0.3.0-rc.2 | 开发验证，未发布 | [比较结果与限制](../plugins/zx-office/docs/architecture/SHARED-PACKAGES.md) |

只登记实际运行过的宿主和提交或归档。编译通过、源码可导入或旧版本桌面预览通过，均不单独作为 Web 兼容证据。
