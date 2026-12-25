# P15 画像解读使用建议语气

## 需求与评审
员工与组织的画像用于帮助主管理解记录、探讨可能的解释和后续可选动作。全部九个维度、三份综合指南、跨维解读与员工总览的积累及发展提示均应遵守。客观时间、人数和登记状态应可核对，不把假设写成事实，不作能力定性、因果定论或人事指令。普通查数和图表展示沿用原口径。

## 实现计划
先测试各输出位置的断言及命令句，再同步指南示范、公共提示、结果检查与重试。有效数据照实写，解释提供可能性，后续动作采用“建议”“可以考虑”等表达。解读仅展示通过检查的完整文本，保留进度，失败共用一次重试并保留画布。测试覆盖成品技能调用、真实模型个人与组织样本及中断。未测主管采纳率。

## P15、K197、H090 验收

src/advisory.ts 提供共享建议语气、断言检查和行动提示。src/generation.ts 对解读的标题、解释、行动及综合两项分别校验。高风险措辞拒绝后沿用原证据重试一次，普通核对动作可转换为建议。流式接口保留进度，解读正文通过整段检查才可见。12 份技能及 27 个案例同步。程序规则不能识别全部中文语义。

在 d0c303c 和 e0734dd 的 0.1.35 基础上使用独立版本号 0.1.36-advisory.1 打包，沿用 031 连接器，不调整并行 036 或默认预装。Node 24.22.2 的测试 VM 补齐窗口卸载使用的定时器。npm.cmd run typecheck、npm.cmd test（115 项）、node scripts/verify-evidence.mjs（32 卡）、npm.cmd run pack:release 和 node scripts/verify-skill-package.mjs release/zx-hr-profile-0.1.36-advisory.1.tgz 通过。按 skill-routing.md 配置拟真环境，scripts/verify-readings.mjs 运行两份综合及九个维度，成就信息复测后，11 项输出按最终语气规则重放通过。未验收整机及 Web/Linux。桌面 docs/zhixun-alignment/portrait-advisory.zh.md。
