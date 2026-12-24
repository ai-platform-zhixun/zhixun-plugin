# 文档工作台的智询标识

[English](OFFICE-BRAND.en.md)

0.30.21 起，P07 的办公首页和 P08 至 P10 的编辑器共用插件自己的 `src/assets/brand.png`。图标与智询桌面版的 `apps/desktop/resources/dce-harness/icon.png` 字节一致。构建机和客户端均不从桌面工程加载图片。文字、表格、演示的专业首页保留文件类型图标和各自名称，抽屉保留蓝色折角。

K194 对应 `src/home.tsx` 的 `brandIcon`。新版本不再引入原先的 `src/assets/icon.png`。构建桌面和 Web 面板时，`scripts/build-client.mjs` 调用 `verifyOfficeMark` 核对批准图标的 SHA256 和嵌入资源。双包核查从两个归档重新读取面板。历史配对包沿用各自登记的摘要。

K195 对应 `scripts/office-brand.mjs` 中的 `brandPage` 和 `brandWordTitle`。完整构建和单页预览都在本地构建副本中设置标题。Word、Excel、PPT 和外壳的标题分别为智询文档、智询表格、智询演示和智询。Word 打开文件后显示实际文件名。上游标题缺失或重复时停止构建。保持文档内容、模型名称、提示和第三方许可证原样。

## 升级核对

1. 使用 Node 24 在插件根目录执行 `node --test tests/office-brand.test.mjs`。确认不合规的本地图片、缺失或重复的标题都会被拒绝。
2. 在配齐离线引擎的 Windows 构建机运行 `npm.cmd run pack:all`，再执行 `npm.cmd run verify:web`。核对同批桌面、Web 和引擎归档。替换批准标识时同步复核图像、校验值和测试。
3. RC2 的 K162、K163 仅供固定的 0.30.0 归档。新包无需按版本追加图标替换逻辑。桌面候选用隔离配置进入工作台，检查深浅色下首页图片实际字节、专业页图标和返回首页。候选通过后再替换预览程序，保留预览数据。
4. 此变更不增加插件权限、跨工作台依赖或宿主接口。预览包通过不代表已发布或已在生产部署。
