# 人力画像 CSV 导出

本目录收录同一份拟真 DuckDB 快照的 29 张表，共 30 个 CSV、1,393,953 条数据行。文件沿用源表列名，使用带 BOM 的 UTF-8 编码、英文逗号和 CRLF 换行。

Excel 中用「数据 → 从文本/CSV」导入，选择 UTF-8 和逗号分隔。工号、长编码或需保留全部有效位的字段，可在「转换数据」中指定为文本。DuckDB 的空值在 CSV 中显示为空白，数组以 JSON 文本导出。

每日工时表 `hr_plus.day` 分成两份，每份含表头，分别导入即可查看全部记录。工作台继续从 `../hr-profile.duckdb` 查询原始快照。

| 来源表 | 数据行数 | CSV |
| --- | ---: | --- |
| `hr.people` | 1,653 | [people.csv（1,653 行）](hr/people.csv) |
| `hr.t05` | 30 | [t05.csv（30 行）](hr/t05.csv) |
| `hr.t07` | 9,656 | [t07.csv（9,656 行）](hr/t07.csv) |
| `hr.t11` | 1,352 | [t11.csv（1,352 行）](hr/t11.csv) |
| `hr.t12` | 922 | [t12.csv（922 行）](hr/t12.csv) |
| `hr.t17` | 1,668 | [t17.csv（1,668 行）](hr/t17.csv) |
| `hr.t19` | 2,160 | [t19.csv（2,160 行）](hr/t19.csv) |
| `hr_plus.career` | 1,819 | [career.csv（1,819 行）](hr_plus/career.csv) |
| `hr_plus.day` | 1,120,091 | [day.part-01.csv（750,000 行）](hr_plus/day.part-01.csv)、[day.part-02.csv（370,091 行）](hr_plus/day.part-02.csv) |
| `hr_plus.monthly` | 54,584 | [monthly.csv（54,584 行）](hr_plus/monthly.csv) |
| `hr_plus.outputs` | 11,659 | [outputs.csv（11,659 行）](hr_plus/outputs.csv) |
| `hr_plus.people` | 1,532 | [people.csv（1,532 行）](hr_plus/people.csv) |
| `hr_plus.practice` | 16,985 | [practice.csv（16,985 行）](hr_plus/practice.csv) |
| `hr_plus.quota` | 4,579 | [quota.csv（4,579 行）](hr_plus/quota.csv) |
| `hr_plus.trips` | 8,780 | [trips.csv（8,780 行）](hr_plus/trips.csv) |
| `main.snapshot_meta` | 1 | [snapshot_meta.csv（1 行）](main/snapshot_meta.csv) |
| `profile_v1.assessment` | 18,844 | [assessment.csv（18,844 行）](profile_v1/assessment.csv) |
| `profile_v1.display_days` | 15,670 | [display_days.csv（15,670 行）](profile_v1/display_days.csv) |
| `profile_v1.display_facts` | 1,532 | [display_facts.csv（1,532 行）](profile_v1/display_facts.csv) |
| `profile_v1.documents` | 47,284 | [documents.csv（47,284 行）](profile_v1/documents.csv) |
| `profile_v1.education` | 2,333 | [education.csv（2,333 行）](profile_v1/education.csv) |
| `profile_v1.history` | 5,508 | [history.csv（5,508 行）](profile_v1/history.csv) |
| `profile_v1.movement` | 469 | [movement.csv（469 行）](profile_v1/movement.csv) |
| `profile_v1.registered` | 44 | [registered.csv（44 行）](profile_v1/registered.csv) |
| `profile_v1.sim_skills` | 2,627 | [sim_skills.csv（2,627 行）](profile_v1/sim_skills.csv) |
| `profile_v1.sim_tasks` | 2,160 | [sim_tasks.csv（2,160 行）](profile_v1/sim_tasks.csv) |
| `sim36.events` | 59 | [events.csv（59 行）](sim36/events.csv) |
| `sim36.project_month` | 42,850 | [project_month.csv（42,850 行）](sim36/project_month.csv) |
| `sim36.training` | 17,102 | [training.csv（17,102 行）](sim36/training.csv) |

源文件 SHA256 为 `636622337810577c041207d6dcc26ec4571067b679911ec07310c3b915598485`。
