# P15 · 组织画像首次进入与等待反馈

Windows RC2 本机拟真版，沿用 028 加载控件。原来点击抽屉后才并行准备名册和组织数据，冷查询阻塞首屏。目标是让用户可以随时返回，结果已准备好时直接看到概览，等待期间使用智询标识和“智能生成中……”。空名单和失败重试单独处理。

## 实现与边界

K197 · Windows Electron 加载独立插件后，由 client.tsx 在首次空闲时发起一次集团汇总读取。OverviewEntry 只移交给首次挂载的工作台，Scope.tsx 复用同一份快照和未完成请求。未进入时五分钟清除、不轮询，卸载取消。先点进来则直接接管，跳过空闲任务。组织、个人、名册、部门与成员图表共用 Loading.tsx，保留深浅主题、减少动画和返回。员工缓存命中校验工号。

H089、H091 · 沿用 Windows 本机固定只读身份、现有版本和范围校验以及三个并发位置。空闲预取会唤醒本地验证环境，不提前查名册、个人记录或调用模型，不持久化到客户端。未扩大权限。Web 不主动预取。禁用空闲任务仍可在打开工作台后读取。升级保留 031 适配器，回退使用上个综合预览。

## 复验

Node 24.22.2。npm.cmd run typecheck、npm.cmd run pack:release、node --test tests/overview-entry.test.mjs tests/loading.test.mjs 通过。桌面验收与版本状态见桌面仓 docs/zhixun-alignment/portrait-035.zh.md。独立候选不等同于生产发布。

## 加载回归

独立 Windows Electron 运行 scripts/portrait-electron.mjs，HR_LAYOUT=entry-cold 时立即打开，entry-warm 等首次集团汇总完成后再进入，entry-wait 为请求注入 2100 毫秒延时检查两种主题的标识、居中、返回与重入。三者分别断言只有一次集团读取。loading 核对名册。上述测试使用隔离用户目录，不能把延时用例算作性能数据。成品以 HR_LAYOUT=entry 运行 scripts/desktop-test.mjs，记录真实点击到概览指标可见的时间，并检查无重复读取、返回工作台和主会话。新版本更换组件时保持入口与数据范围断言。
