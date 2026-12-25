# zhixun-plugin

智询桌面端与 Web 端公共插件的源码工作区。目标是让同一插件在两端各自声明且实测通过的宿主上使用同一份源码、版本和兼容契约。

- 人力画像工作台 `zx-hr-profile` 1.0.0 的安装、离线启动与数据更新见[安装使用说明](plugins/zx-hr-profile/docs/install.md)。

## 当前状态

2026-12-22 建立独立 Git 仓库，已迁入 [zx-office](plugins/zx-office/docs/architecture/SHARED-PACKAGES.md)。公共工程从同一版本产生桌面与 Web 两个插件，Linux 服务单独部署。在 plugins/zx-office 执行 `npm.cmd run pack:all` 生成两包和引擎，执行 `npm.cmd run verify:dual` 对照归档并运行双端回归。桌面基座升级和插件兼容契约由[三仓匹配实施计划](../zhixun-desktop/docs/superpowers/plans/2026-12-22-zhixun-alignment.md)分阶段交付。

## 目录

```text
zhixun-plugin/
├── plugins/        # 公共插件工程，每个插件一个独立目录
├── docs/           # 插件规范、兼容矩阵和开发记录
└── AGENTS.md       # 本仓强制规则
```

插件工程沿用现有 `zhixun-desktop/plugin-project` 的独立包结构：

```text
plugins/<plugin-id>/
├── package.json
├── cordis.patch.yml
├── src/
├── scripts/build.mjs
├── tests/
└── README.md
```

根目录暂不引入公共运行依赖。目标宿主版本与构建工具确定后，再增加只负责校验、枚举和构建的根工具；每个插件自行声明并锁定依赖。插件开发先走独立兼容验证，再进入正式预装或发布清单。

文档工作台的唯一编辑内核位于 plugins/zx-office/engine。构建无需克隆其他产品仓库。首次准备依赖、受控模板及双端验收见[独立构建](plugins/zx-office/docs/architecture/OFFICE-INDEPENDENT.md)。
