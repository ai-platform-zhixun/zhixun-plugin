# 人力画像本地数据

分析引擎从 `engine/hr-data.duckdb` 只读获取 V1.3 组织标准化业务数据。首次在用户目录初始化独立标签库，模板为 `engine/hr-profile.duckdb`。用户修订和标签结果保存在用户工作库。详见[双库连接说明](../docs/analysis-engine.md)。

前台画像从此目录只读打开 `hr-profile.duckdb`。安装到只读目录时，可通过宿主环境变量 `ZHIXUN_HR_DATA_DIR` 指向独立的本机 `data` 目录。

本目录的数据文件由使用方本地保管，独立于源码和插件包。迁移、部署与复验见 [本地文件模式](../docs/local-data.md)。
