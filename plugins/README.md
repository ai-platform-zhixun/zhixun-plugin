# 插件工程

每个一级目录是一个独立插件工程，目录名与插件包 ID 的稳定标识对应。[zx-office](zx-office/docs/architecture/SHARED-PACKAGES.md) 已迁入，双端共用一个版本和构建入口。

新建或迁入插件前，先完成实施方案中的兼容契约和模板校验，不直接复制旧构建包装成新版本。目录应包含 `package.json`、`cordis.patch.yml`、`src/`、`scripts/build.mjs`、`tests/` 和 `README.md`。验证支持范围后，在 [兼容矩阵](../docs/compatibility.md) 登记实际宿主版本与证据。
