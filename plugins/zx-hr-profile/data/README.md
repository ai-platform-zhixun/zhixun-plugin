# 人力画像本地数据

花名册、组织和员工画像、洞察、问答与分析引擎共用以下文件。

- `engine/hr-data.duckdb` 为 V1.3 只读业务库。
- `engine/hr-profile.duckdb` 是标签库空模板。首次使用复制到当前用户数据目录，后续只读写用户副本。
- `python/` 存放 Windows 离线运行环境。

禁止从外层单库、CSV 或网络回退。数据库、用户副本和 Python 运行环境不随源码提交。见[部署和复验](../docs/local-data.md)。

## 历史资料

主分支保留 [1,532 人单库快照](hr-profile.duckdb) 和 [CSV 索引](csv/README.md) 供复核。1.0.27 运行时使用上面的双库。历史快照不参与预览启动和缺失数据回退。标准业务库构建见 [V1.3 模型](../docs/standard-hr-model/README.md)。
