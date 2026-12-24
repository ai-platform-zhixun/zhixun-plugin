# Word 选区字体与文件框修复计划

依据 [Word 需求](../../word/WORD-PRD.md) 的排版和选区写入边界。沿用现有文件入口、系统选择框、选区引用、修订开关和状态回执，不新增界面。面向本机编辑的员工，先保障目标、范围和可撤销性。

1. 用 home-test 的 --word-picker 记录系统窗口的所有者、前台和取消。GenOffice 的 docs-main.ts 使用宿主窗口，智询的 web-only 外壳隐藏。只在 Windows 桌面缺少可见父窗口的打开期间使用临时所有者，退出释放，不显示隐藏外壳，不改 Web 文件授权。
2. 用 --word-font --word-evidence 模拟选中 234 字请求仿宋和模型原样返回。保留文字替换拒绝空改动的规则。独立识别明确的字体要求，复用 GenOffice executeOps 的 selection 和 setFont。沿用写入校验，跳过模型和正文重建。范围变化、特殊对象及不明确的格式指令不得误改正文。
3. 对照混排、边界、重复设置、撤销、修订、另存重开和 Word 回读。用 pack:all、verify:web 和隔离 Windows 验收区分构建、开发验证和正式发布。
