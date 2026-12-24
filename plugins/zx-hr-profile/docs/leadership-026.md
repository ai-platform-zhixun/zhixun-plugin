# P15 人力画像 0.1.26 组织树、主题分析与传统看板

## 现行需求
沿用九维、Windows 独立插件和模型权限。领导先选范围，查看集团、一级单位、部门或员工。传统看板保留四个组织维度和五个员工维度，概览用六张参考图的布局，一级单位分人员结构与工作状态、年龄与工作年限、学历与专业及人才发展三页。人员多时分页，保留全屏空间给图表。切换单位或打开成员仍在原模式，返回恢复原页。传统模式不调用模型，不显示对话与 AI 操作。
## 设计与验收
智能画像按业务主题组织子卡。单卡切图仅改本卡，联动选择限当前对象，分析与建议置于数据组下方。组织树自上而下按组织和登记岗位展开，人员可点击。集团和一级单位比较下级人力与工时，部门观察有效人周和分布。缺少分管关系、头像、可用工时、班次规则时不补造汇报关系、照片、饱和率或迟到人数。缺失和实测为零分开。只读取授权拟真库，组织聚合不带姓名，部门名册按需查询，资料不写入制品。用桌面 Electron 核对六页、双主题、窄窗、个人下钻返回和单卡切换，核实模型只在主动分析时调用。

## 实测与限制

- Windows RC2 0.3.0-rc.2，Node 24.22.2。使用现有依赖运行 `npm.cmd run typecheck` 和 `npm.cmd run pack:release`。插件归档 SHA256 为 `6dc05bc3b4dc6ca037fac24f4d2569e36af6cccbd532bb166862c707ba0e8682`。
- `node --test tests/leadership.test.mjs tests/portrait.test.mjs tests/generation.test.mjs tests/regions.test.mjs tests/studio.test.mjs tests/weknora.test.mjs` 通过 29 项。Electron 运行 `node scripts/portrait-electron.mjs`，HR_LAYOUT=boards 检查 1366 × 768 六页深浅主题、部门到员工及返回，HR_LAYOUT=tree 检查树、联动和两级工时。HR_LAYOUT=linked 且 HR_LIVE=1 验证开发模型单卡由环形改柱形、相邻异动卡保留及年龄和人员状态跨维度综合分析。验证限本地开发环境，不代表发布。
- 拟真库只有一个完整周，五年规模和新增仅显示已有年末记录。未接通职能板块、境外经历、党支部、家庭关系、晋升资格判据和转任预测等字段时，保留可核实的成员和任职统计，缺项见各页数据范围。出生地区与海外经历含义不同。员工头像仅展示可用图片，无图时显示姓氏。个人工时与同组中位数对照不用于评价绩效。
- 实现入口为 `src/ClassicBoard.tsx`、`src/EmployeeBoard.tsx`、`src/BoardViz.tsx`、`src/boards.css`。组织关系与投入见 `src/PortraitViews.tsx`、`src/PeerWork.tsx`。跨卡执行见 `src/Tile.tsx`、`src/generation.ts` 与 `src/leadership.ts`。沿用 H090/H091，部署 `scripts/hr-source.py` 到只读适配器所在目录并核对 `src/bridge.mjs` 中的摘要，保留旧适配器用于旧客户端。不分发数据、密钥和验收截图。

## 整机复验

在 Windows PowerShell 设定 `$env:HR_LAYOUT='boards'`，运行 `node scripts/desktop-test.mjs D:/AI_Project/zhixun-desktop 'D:/AI_Project/zhixun-desktop/dist/dce-super-harness/DCE SUPER HARNESS.exe' f0b90b19d7fe6b8e28732e2380ff9ac38bb33606f86b369dc02169a7c9bd2951`。限定本机拟真环境，先确认没有在用的预览。六页在 1280 × 782 的实际内容区宽高无溢出，进入员工后返回部门及集团通过。观察到集团预读 503 后再读 200，其余范围成功。对照页面与智能模式的双主题切换另用 HR_LAYOUT=1 核对。
