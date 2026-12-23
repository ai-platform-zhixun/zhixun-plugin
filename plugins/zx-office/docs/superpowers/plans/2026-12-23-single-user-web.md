# 单用户双平台 Web 实施计划

依据 [需求与设计](../../architecture/SINGLE-USER-WEB.md)。当前会话直接执行。Node 24、Electron、TypeScript、现有 Rust 表格组件，全部使用离线输入。重点审查私有文件、进程退出及平台混包。

- [x] 先运行 node --test tests/web-platform.test.mjs 验证缺口。扩展 src/web/host.mjs、src/web/service.ts 和运行时，拒绝错包，按平台启动、探活和回收。保留桌面默认值。
- [x] 修改 scripts/pack-web.mjs、verify-packages.mjs，隔离 Windows 检查点，核对两个原生程序、Electron 和共享渲染资源。npm.cmd run pack:all 必须生成同代归档。
- [x] 复用 scripts/verify-web.mjs 在两个真实引擎上测试三类文件，覆盖重启、另存、恢复和撤权。执行 npm.cmd test、npm.cmd run verify:dual，保留证据，失败逐项诊断。
- [x] 同步部署说明、跨仓编号和实测边界，核对本轮变更并备份。未执行的现场验收单列。
