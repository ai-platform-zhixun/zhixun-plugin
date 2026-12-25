# P15 · K197 男、女通用头像与部门照片

## 需求与验收

优先使用合法内嵌照片。集团本部纪检办公室六人保留指定职业照。没有照片或照片无法解码时，按登记性别显示男、女各一张通用图标。员工花名册、员工画像、传统看板、组织架构成员和已登记分管领导共用同一判定。不得凭姓名猜测或按列表顺序匹配。缺少映射显示原姓氏，切换、排序、翻页、下钻和重进不应串图。不增加标识、按钮、额外请求或模型调用。

早期方案只给六人配图，后来试过每人独立插画。0.1.37-portraits.4 取代两个方案的无照片规则，取消个人造型分配、年龄分组和插画查重。照片优先级不变。

## 实现与边界

员工使用层由 src/Face.tsx 和 src/Illustration.tsx 绘制。专业层按花名册 emp、基本信息工号、组织 code 对应。数据来自固定的 2026-12-19 拟真名册。六张 192 像素照片按工号匹配，图标表只有数字索引与两种取值。src/staff-styles.ts 的 staffKey 仅用于查找，不能充当匿名化或鉴权。构建时检查重复键、缺失工号、非法分组、照片超范围、重复照片及总数。图标表含六人的回退值。浏览器不加载外部文件，不写缓存，不改员工资料。智能执行层不接收图片或索引，治理层 H089–H091、既有只读权限及退出释放不变。

这是独立 Windows 开发包，不依赖其他业务工作台。普通构建的两个映射均为空，旧版宿主不新增配置。素材、名册、验收图与包只留本机。名单变化重新核对并生成，切换普通构建可退出演示。生产环境仍需按实际授权数据重新设计，不能分发本机演示包。

## 构建与复验

在插件目录用 Node 24.22.2 和本机离线依赖。先执行 `npm.cmd run typecheck`、`npm.cmd test`、`node scripts/verify-evidence.mjs`。普通构建用 `npm.cmd run build`。本机演示构建使用已有 Edge 在离线页面将原图缩放至 192 像素。

1. 设置 HR_FACE_DIR 为仅含六张工号命名 PNG 的本地目录，ZHIXUN_PLUGIN_ROOT 为独立输出根。将本机只读名册转换成二元数组的 JSON 数组，通过标准输入传给 `node scripts/build.mjs --demo-faces "$env:HR_FACE_DIR" "$env:ZHIXUN_PLUGIN_ROOT"`。每行只传字符串工号和分组，登记男为 0、女为 1，不接受未知值。仅限本次 1,532 人快照。拒绝覆盖已有输出。
2. 设置 HR_FACE_PACKAGE 为输出根下的 plugins/zx-hr-profile，在其中执行 `npm.cmd pack --ignore-scripts --offline --pack-destination release`。从桌面目录用独立输出根生成综合预览清单，按 Windows 开发预览文档打包。
3. 回到源码目录，以相同输入执行 `node scripts/check-illustrations.mjs`。检查普通包隔离、成品映射、六张缩略图、男 899 和女 627，以及两种图标在 26 像素圆形显示时可区分。设置 HR_LAYOUT 为 faces、HR_ELECTRON 为当前桌面 Electron、HR_EVIDENCE 为独立验收目录。运行 `node scripts/portrait-electron.mjs` 核对全部 62 页、两类头像跨页面、双主题、传统看板与损坏回退。
4. 综合候选用 `node scripts/desktop-test.mjs "$env:HR_CHECKOUT" "$env:HR_INSTALLER" "$env:HR_SHA256"` 另验抽屉及头像。见桌面台账 portrait-faces.zh.md 和备份分支 backup/hr-staff-portraits-20261225。未逐一打开所有员工的个人页和组织节点，未验收 Web、Linux 和正式员工权限。

整机复验通过。组织架构进入个人页后，先返回组织画像，再返回首页，最后点击返回主会话。桌面记录 00d0579eb。
