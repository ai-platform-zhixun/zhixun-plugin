# P15 · 双视角分层画像需求与验收

用户确认按九维分层 HTML 落地。主管需要快速浏览，HR 需要核对日期、培训与履职，均可从两概览到五个员工和四个组织维度，切换精简或全面、领导或人力视角。验收覆盖 22 页 × 两视角、全面版每组、图下解读、证据和草稿。切换不能混用对象、权限、口径和旧响应。无关系或日期不得推断。老分析、组织树、员工回访、专题和传统看板保留。无派单、无新授权。实测前不承诺耗时。

## 设计与计划

复用 React、ECharts 和原有并排部门树，组织分支与人员关系分开。展示层按主题声明选择组件，业务层按对象复用摘要、按维度读取扩展，智能层先给统计说明再按需使用专业技能，治理层只允许现有固定拟真角色与批准字段。先测缓存和缺项，再完成组件、双概览及九维、Electron 和旧功能复验。服务失败保留基础页并提供重试。
## 确认后的修改与实现

固定拟真数据取代滚动刷新。scripts/hr-source.py 与本机 hr-studio-036.py 一致，保留旧连接器。H091 先核验宿主摘要和固定只读角色，在同一只读事务按对象、快照、筛选一次提取基础和分维文件，前端只按需读明细。目录 /dev/shm/zx-hr-profile-layered-v1 内用范围摘要隔离，锁定并按双槽写入，最后切换 manifest.json。员工 basic、career、competency、achievement、effort，组织 structure、staffing、capability、workload。两概览共用 core 和对应扩展。冷范围首次提取，已有文件不随时间或库写入更新。主动点击日期刷新当前范围，花名册和部门名单单独缓存。容器重启丢失临时文件，下次重新抽取。损坏拒读。桌面仅会话内存，工作台关闭释放，浏览器不持久化人员数据。

H089 使用原 POST 入口，detail 限对象类型且禁止查找和名单混用。H090 专业解读按 audience 四种枚举和 revision 验证，按对象、页、视角、模型隔离。src/Layered.tsx 在指标下显示统计或主动模型解读，图下为本地统计说明，原智询分析画布保留分组模型、依据、对话、联动与专题。表内登记角色不能推断直接汇报，缺少月末名册时显示当前人员记录覆盖。现有单位映射不足以拆分合并子公司。分管、实际工作组、成果采用、真实排班及生产权限待补，不推定缺勤或绩效。固定快照仅限 Windows 本机拟真环境。

## 复验

Windows Node 24.22.2。本地已有依赖执行 npm.cmd run typecheck、npm.cmd test、npm.cmd run pack:release、node scripts/verify-evidence.mjs。按 README 配置 HR_ELECTRON 和独立 HR_EVIDENCE，运行 node scripts/portrait-electron.mjs，HR_LAYOUT 分别为 layer-person、layer-org、tree。可用 inspect 手动查看，附 --smoke 隐藏窗口自动退出。layer-org 可按 skill-routing.md 启用授权的 HR_LIVE 模型。核对两套概览、员工五维及组织四维均可切换展示深度和视角，草稿隔离、全面数据复用、部门比较条形图、热力图、箱线图、直属范围和回访。配套桌面台账 portrait-036.zh.md。默认预览、生产与真实员工数据均不在本轮验收内。
