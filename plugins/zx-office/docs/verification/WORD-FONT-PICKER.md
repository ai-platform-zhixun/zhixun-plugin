# Word 选区改字体与打开本地文件

0.30.19 开发验证，P07 K188、P08 K189。依据 [Word 需求](../word/WORD-PRD.md) 和 [修复计划](../superpowers/plans/2026-12-24-word-font-picker.md)。

## 原因与实现

GenOffice 的 `apps/docs/src/renderer/ai/ops.ts` 用 `setFont` 合并每个文字片段的格式。原版的 `ai/selection-scope.ts` 允许范围内的格式操作。智询选区助手原先只下发 `replace_selection` 或 `replace_blocks`，在 234 字合成案例里返回相同文字时，`scripts/proofing.mjs` 拒绝了替换。

`src/word-font.ts` 识别明确的单字体要求，匹配内置及配套字体。`scripts/word-font.mjs` 在已绑定的发送流程中，经过 `guardDocumentTool`、会话、当前文档与选区校验后调用原生操作。写入目标固定为 selection，冻结 from 和 to，保留原生范围保护及撤销。按工具栏规则把仿宋同时写入中文和西文字体槽，西文字体只改西文槽。回读格式后才报告效果。相同字体不重复写入。未选择文字、已有修订、非普通正文或特殊对象不自动写入。该路径不调用模型，不替换文字，不覆盖原件。问答和改写继续走原有权限判断。复合排版、任意字体和表格单元格不在本次保证范围。

原版 `apps/docs/src/main/docs-main.ts` 把系统对话框交给可见窗口。桌面嵌入模式的引擎窗口隐藏。`src/index.ts` 只给本机桌面子进程设置 `ZX_DESKTOP_PICKER=1`。`scripts/catalog.mjs` 在 Windows 且没有可见父窗口时创建临时透明所有者，打开时置前，2.5 秒后撤销置顶，成功、取消和异常均释放。沿用原生文件过滤、上次目录和一次性打开凭证。Windows 前台策略可保留其他应用的键盘焦点。浏览器选文件、文件授权和另存框保持原流程。

## 复验

在公共插件目录使用本机 Node 24.22.2 和已有离线依赖。用 `npm.cmd run pack:all` 生成同代候选，再串行执行下列命令。测试文稿只含合成文字。

```powershell
npm.cmd test
node scripts/home-test.mjs --word-picker
node scripts/home-test.mjs --word-font --word-evidence
if ($LASTEXITCODE -ne 0) { throw 'Word 选区验证失败' }
$sample = Get-ChildItem -LiteralPath .evidence -Filter 'word-font-*.docx' | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
pwsh -NoProfile -File tests/verify-word-font.ps1 -Sample $sample.Name
node scripts/native-test.mjs --proof
npm.cmd run verify:web
npm.cmd run verify:dual -- --office
```

- 修复前，Windows 的 GetForegroundWindow 未指向文件框。修改后检查原生窗口所有者、WS_EX_TOPMOST、自动解除和取消后入口恢复。前台焦点单独输出。后台自动化有过 foreground=False，也测得 foreground=True。
- 选中 234 字，含数字和 12 个加粗字符。输入“调整字体为仿宋”，验证文字不变、字号不变、选区外各两字仍为宋体、无模型请求、重复设置不写、撤销重做、另存后新建并重新打开。同一测试检查智询格式修订、已有修订时拒写和跨三段同句的部分选择。
- 使用 Microsoft Word 16.0 只读打开本机测试副本。核对全文 238 字，字符区间 [2,236) 的 NameFarEast 和 NameAscii 都为仿宋，前后中文为宋体，14 磅和局部加粗保留。测试不触及用户文件。
- 原生校对回归覆盖深浅纸张、选区漂移、延时写入、禁止工具、翻译撤销、校对与中断。

## 2026-12-24 验证范围

Windows 现有依赖下单元测试 448 项通过，3 项跳过，0 项失败。独立 Electron 完成上述文件框、选区、保存重开、校对和修订验证，Microsoft Word 16.0 只读回验前后文件摘要一致。pack:all 和 verify:web 通过，包含本机 WSL 的 Linux 服务与浏览器回归。构建使用当前公共工作区，含并行开发中的改动。

verify:dual -- --office 通过。双包前后相同，三编辑器的技能目录与绑定一致。覆盖取消保存、文件恢复、断开重连、权限拒绝及 Microsoft Word、Excel 和 PowerPoint 16.0 只读检查。

桌面归档原始宿主范围为 `>=0.2.2-rc.5 <0.3.0-0`。verify-hosts 用现行兼容性检查器核对原目标及错误平台拒绝，单独报告 RC2 的兼容性。原始归档不能直接安装到 RC2。仅在独立开发候选中按摘要核准转换宿主声明。详见桌面库 `docs/zhixun-alignment/office-word-0.30.19.zh.md`。默认预览、正式预装和生产服务未变更。生产浏览器连接 Linux 后端、员工环境和内网试点待验。
