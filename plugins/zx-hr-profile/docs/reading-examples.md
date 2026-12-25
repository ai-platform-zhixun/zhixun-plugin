# P15 九维解读案例与验收

## 需求评审
主管希望看到当前对象最有用的特点、从经历或分布得出的解释，以及能验证该判断的工作材料。原有指南只讲规则，生成内容有时重复表格、把面谈问题当作结论，或将缺记录写成能力不足。每维增设三种情境，覆盖有依据的联系、不同解释和材料不足。优先检验能力素质的实际取舍、成就信息的贡献边界。不新增评分、人事处置、数据源或员工样稿。

## 设计与顺序
参考内容放在各技能自己的 references/examples.md，使用虚构业务。每个案例给出条件、示范解读和核实方法。装配时只注入当前技能的示例，与正文一起校验。不能把示例当成本次数据、引用或数字凭据。综合指南与非解读路径保持不变。先测缺失和串用，再写案例、检查成品和模型请求，最后比较同一拟真快照与模型的前后原文。

## 验收标准
每项单独审阅三点。事实与范围正确，明确区分已知与假设。解释至少一个非显然的联系、差异或判断条件。给出能区分两种解释的核实动作。三项均满足且未移植案例才记为达到。证据错误即退回，薄弱项注明原因。对照另一岗位的能力和成就。保留失败记录和复测结果，不以一次生成推断长期准确率。

## 案例入口

- [基本信息](../skills/hr-position/references/examples.md)
- [关键历练](../skills/hr-career/references/examples.md)
- [能力素质](../skills/hr-competency/references/examples.md)
- [成就信息](../skills/hr-contribution/references/examples.md)
- [工作投入](../skills/hr-effort/references/examples.md)
- [组织结构](../skills/hr-structure/references/examples.md)
- [人员配置](../skills/hr-staffing/references/examples.md)
- [组织能力](../skills/hr-org-capability/references/examples.md)
- [工时投入](../skills/hr-org-hours/references/examples.md)

## 实现与复验

公共插件 0.1.34。K197、H090 在 src/bridge.mjs 的 readGuide 合并指南和本维案例，构建与加载共用摘要。src/methods.ts 保留任务内容和最近两项项目，去除角色总数，完整资料仍在本地。src/generation.ts 分开示范和用户证据，约束同月顺序、工作难度与个人短板、任务标完与成果采用，个人解读的常见代词用中性称呼。检查只能拦截部分固定表述，不能保证模型判断无误。沿用 031 只读适配器，升级按整包替换。

Windows Node 24.22.2 按 skill-routing.md 设置拟真环境，依次运行 npm.cmd run typecheck、npm.cmd test、node scripts/verify-evidence.mjs、npm.cmd run pack:release、node scripts/verify-skill-package.mjs release/zx-hr-profile-0.1.34.tgz。107 项测试、32 卡、九维成品模型输入及示例错置检查通过。真实模型用 node scripts/verify-readings.mjs，HR_CASES 设为 sample-1,sample-2,sample-3,sample-4,sample-5,org-1,org-2,org-3,org-4,control-3,control-4。两版使用不同 HR_RUN 名，先在 0.1.33 再在本轮分维复测。工作投入两版均发生过数字校验失败并另行复测。原文和依据只存在本机。个人称呼调整由相同输出重放和自动测试验证。

按当前样本审阅，基本信息、关键历练、能力素质、人员配置、工时投入达到本轮标准。成就价值、个人工时因果、任期关系表述和独立履职证据仍需改进。结论不代表全员或反复生成的准确率。桌面配套 docs/zhixun-alignment/portrait-034.zh.md。未发布。
