-- 第二库 V1.2。仅在独立新文件中建空表，不附加第一库，不导入旧标签。
BEGIN TRANSACTION;
CREATE SCHEMA feature;
CREATE SCHEMA insight;

CREATE TABLE feature.semantic_field (
    "id" VARCHAR PRIMARY KEY,
    "semantic_key" VARCHAR NOT NULL,
    "revision" VARCHAR NOT NULL,
    "object_name" VARCHAR NOT NULL,
    "column_name" VARCHAR NOT NULL,
    "meaning" VARCHAR NOT NULL,
    "grain" VARCHAR NOT NULL,
    "unit" VARCHAR,
    "time_basis" VARCHAR NOT NULL,
    "join_path" VARCHAR NOT NULL,
    "null_rule" VARCHAR NOT NULL,
    "access_class" VARCHAR NOT NULL,
    UNIQUE ("semantic_key", "revision")
);
COMMENT ON TABLE feature.semantic_field IS '一条已确认的语义字段快照';
COMMENT ON COLUMN feature.semantic_field."id" IS '本表稳定记录号';
COMMENT ON COLUMN feature.semantic_field."semantic_key" IS '语义标识';
COMMENT ON COLUMN feature.semantic_field."revision" IS '语义版本';
COMMENT ON COLUMN feature.semantic_field."object_name" IS '来源表或视图';
COMMENT ON COLUMN feature.semantic_field."column_name" IS '字段';
COMMENT ON COLUMN feature.semantic_field."meaning" IS '业务释义';
COMMENT ON COLUMN feature.semantic_field."grain" IS '对象及行含义';
COMMENT ON COLUMN feature.semantic_field."unit" IS '单位';
COMMENT ON COLUMN feature.semantic_field."time_basis" IS '时间口径';
COMMENT ON COLUMN feature.semantic_field."join_path" IS '允许的关联路径';
COMMENT ON COLUMN feature.semantic_field."null_rule" IS '空值处理';
COMMENT ON COLUMN feature.semantic_field."access_class" IS '使用范围';

CREATE TABLE feature.definition (
    "id" VARCHAR PRIMARY KEY,
    "definition_key" VARCHAR NOT NULL,
    "revision" VARCHAR NOT NULL,
    "kind" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "target_type" VARCHAR NOT NULL,
    "rule_ref" VARCHAR NOT NULL,
    "rule_digest" VARCHAR NOT NULL,
    "privacy" VARCHAR NOT NULL,
    UNIQUE ("definition_key", "revision"),
    CHECK (kind IN ('METRIC','TAG'))
);
COMMENT ON TABLE feature.definition IS '一份已发布的只读定义摘要';
COMMENT ON COLUMN feature.definition."id" IS '本表稳定记录号';
COMMENT ON COLUMN feature.definition."definition_key" IS '定义号';
COMMENT ON COLUMN feature.definition."revision" IS '版本';
COMMENT ON COLUMN feature.definition."kind" IS '指标或标签';
COMMENT ON COLUMN feature.definition."title" IS '业务名称';
COMMENT ON COLUMN feature.definition."target_type" IS '适用对象';
COMMENT ON COLUMN feature.definition."rule_ref" IS '规则存档定位';
COMMENT ON COLUMN feature.definition."rule_digest" IS '规则摘要';
COMMENT ON COLUMN feature.definition."privacy" IS '敏感级别';

CREATE TABLE feature.dependency (
    "id" VARCHAR PRIMARY KEY,
    "definition_id" VARCHAR NOT NULL REFERENCES feature.definition(id),
    "field_id" VARCHAR REFERENCES feature.semantic_field(id),
    "upstream_id" VARCHAR REFERENCES feature.definition(id),
    CHECK ((field_id IS NULL) <> (upstream_id IS NULL) AND (upstream_id IS NULL OR upstream_id<>definition_id))
);
COMMENT ON TABLE feature.dependency IS '定义对语义字段或另一项定义的依赖';
COMMENT ON COLUMN feature.dependency."id" IS '本表稳定记录号';
COMMENT ON COLUMN feature.dependency."definition_id" IS '使用方';
COMMENT ON COLUMN feature.dependency."field_id" IS '输入字段';
COMMENT ON COLUMN feature.dependency."upstream_id" IS '上游定义';

CREATE TABLE feature.observation (
    "id" VARCHAR PRIMARY KEY,
    "source_release_id" VARCHAR NOT NULL CHECK (length(trim(source_release_id)) > 0),
    "definition_id" VARCHAR NOT NULL REFERENCES feature.definition(id),
    "scope_key" VARCHAR NOT NULL,
    "subject_id" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "value_num" DECIMAL(28,8),
    "value_text" VARCHAR,
    "value_bool" BOOLEAN,
    "state" VARCHAR NOT NULL,
    "denominator" DECIMAL(20,6),
    "covered" DECIMAL(20,6),
    "calculated_at" TIMESTAMPTZ NOT NULL,
    "run_ref" VARCHAR NOT NULL,
    UNIQUE ("source_release_id", "definition_id", "scope_key", "subject_id", "from_on", "until_on"),
    CHECK (state IN ('KNOWN','UNKNOWN','CONFLICT','NA','PENDING') AND (CASE WHEN value_num IS NULL THEN 0 ELSE 1 END + CASE WHEN value_text IS NULL THEN 0 ELSE 1 END + CASE WHEN value_bool IS NULL THEN 0 ELSE 1 END)=CASE WHEN state='KNOWN' THEN 1 ELSE 0 END),
    CHECK (from_on < until_on),
    CHECK ("denominator" >= 0),
    CHECK ("covered" >= 0)
);
COMMENT ON TABLE feature.observation IS '同口径同对象同窗口一条正式计算结果';
COMMENT ON COLUMN feature.observation."id" IS '本表稳定记录号';
COMMENT ON COLUMN feature.observation."definition_id" IS '定义';
COMMENT ON COLUMN feature.observation."scope_key" IS '组织归属及样本口径';
COMMENT ON COLUMN feature.observation."subject_id" IS '对象稳定号';
COMMENT ON COLUMN feature.observation."from_on" IS '窗口起日';
COMMENT ON COLUMN feature.observation."until_on" IS '窗口止界';
COMMENT ON COLUMN feature.observation."value_num" IS '数值';
COMMENT ON COLUMN feature.observation."value_text" IS '分类结果';
COMMENT ON COLUMN feature.observation."value_bool" IS '布尔结果';
COMMENT ON COLUMN feature.observation."state" IS '结果状态';
COMMENT ON COLUMN feature.observation."denominator" IS '分母';
COMMENT ON COLUMN feature.observation."covered" IS '覆盖量';
COMMENT ON COLUMN feature.observation."calculated_at" IS '计算时刻';
COMMENT ON COLUMN feature.observation."run_ref" IS '运行编号';
COMMENT ON COLUMN feature.observation."source_release_id" IS '第一库 ingest.release.id，写入时由引擎核验';

CREATE TABLE feature.support (
    "id" VARCHAR PRIMARY KEY,
    "observation_id" VARCHAR NOT NULL REFERENCES feature.observation(id),
    "source_table" VARCHAR NOT NULL,
    "source_id" VARCHAR NOT NULL,
    "role_code" VARCHAR NOT NULL,
    "evidence_ref" VARCHAR
);
COMMENT ON TABLE feature.support IS '结果的一项原始依据或上游结果';
COMMENT ON COLUMN feature.support."id" IS '本表稳定记录号';
COMMENT ON COLUMN feature.support."observation_id" IS '本次结果';
COMMENT ON COLUMN feature.support."source_table" IS '证据表';
COMMENT ON COLUMN feature.support."source_id" IS '记录编号';
COMMENT ON COLUMN feature.support."role_code" IS '支持反证或缺口';
COMMENT ON COLUMN feature.support."evidence_ref" IS '授权定位';

CREATE TABLE insight.finding (
    "id" VARCHAR PRIMARY KEY,
    "source_release_id" VARCHAR NOT NULL CHECK (length(trim(source_release_id)) > 0),
    "issue_key" VARCHAR NOT NULL,
    "audience" VARCHAR NOT NULL,
    "subject_type" VARCHAR NOT NULL,
    "subject_id" VARCHAR NOT NULL,
    "topic" VARCHAR NOT NULL,
    "question_code" VARCHAR NOT NULL,
    "primary_value" VARCHAR NOT NULL,
    "finding_type" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "grade" VARCHAR NOT NULL,
    "display_mode" VARCHAR NOT NULL,
    "headline" VARCHAR NOT NULL,
    "boundary" VARCHAR NOT NULL,
    "proposal" VARCHAR,
    "generation_ref" VARCHAR NOT NULL,
    "approved_by" VARCHAR NOT NULL,
    "approved_at" TIMESTAMPTZ NOT NULL,
    "next_on" DATE,
    "case_id" VARCHAR,
    UNIQUE ("source_release_id", "issue_key", "audience", "subject_type", "subject_id", "from_on", "until_on"),
    CHECK (grade IN ('VERIFIED','LEAD','GAP') AND primary_value IN ('A','B','C','D','E','F','G','H') AND display_mode IN ('STANDING','DYNAMIC','TOPIC')),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE insight.finding IS '某个事项针对一个读者范围的一次研判';
COMMENT ON COLUMN insight.finding."id" IS '本表稳定记录号';
COMMENT ON COLUMN insight.finding."issue_key" IS '跨版事项号';
COMMENT ON COLUMN insight.finding."audience" IS '读者范围';
COMMENT ON COLUMN insight.finding."subject_type" IS '对象类型';
COMMENT ON COLUMN insight.finding."subject_id" IS '对象编号';
COMMENT ON COLUMN insight.finding."topic" IS '主题号';
COMMENT ON COLUMN insight.finding."question_code" IS '业务问题';
COMMENT ON COLUMN insight.finding."primary_value" IS '主要管理价值';
COMMENT ON COLUMN insight.finding."finding_type" IS '发现类型';
COMMENT ON COLUMN insight.finding."from_on" IS '起日';
COMMENT ON COLUMN insight.finding."until_on" IS '止界';
COMMENT ON COLUMN insight.finding."grade" IS '判断级别';
COMMENT ON COLUMN insight.finding."display_mode" IS '呈现方式';
COMMENT ON COLUMN insight.finding."headline" IS '结论摘要';
COMMENT ON COLUMN insight.finding."boundary" IS '证据边界';
COMMENT ON COLUMN insight.finding."proposal" IS '下一步';
COMMENT ON COLUMN insight.finding."generation_ref" IS '规则或模型运行版本';
COMMENT ON COLUMN insight.finding."approved_by" IS '复核方';
COMMENT ON COLUMN insight.finding."approved_at" IS '确认时刻';
COMMENT ON COLUMN insight.finding."next_on" IS '复查日';
COMMENT ON COLUMN insight.finding."case_id" IS '关联管理事项';
COMMENT ON COLUMN insight.finding."source_release_id" IS '第一库 ingest.release.id，写入时由引擎核验';

CREATE TABLE insight.analysis_step (
    "id" VARCHAR PRIMARY KEY,
    "finding_id" VARCHAR NOT NULL REFERENCES insight.finding(id),
    "method" VARCHAR NOT NULL,
    "applied" BOOLEAN NOT NULL,
    "detail" VARCHAR NOT NULL,
    UNIQUE ("finding_id", "method"),
    CHECK (method IN ('COMPARE','DECOMPOSE','LINK','GAP'))
);
COMMENT ON TABLE insight.analysis_step IS '一条洞察对一种分析方法的核对';
COMMENT ON COLUMN insight.analysis_step."id" IS '本表稳定记录号';
COMMENT ON COLUMN insight.analysis_step."finding_id" IS '研判';
COMMENT ON COLUMN insight.analysis_step."method" IS '分析动作';
COMMENT ON COLUMN insight.analysis_step."applied" IS '是否适用';
COMMENT ON COLUMN insight.analysis_step."detail" IS '操作口径及结果或不适用原因';

CREATE TABLE insight.citation (
    "id" VARCHAR PRIMARY KEY,
    "step_id" VARCHAR NOT NULL REFERENCES insight.analysis_step(id),
    "source_table" VARCHAR NOT NULL,
    "source_id" VARCHAR NOT NULL,
    "kind" VARCHAR NOT NULL,
    "locator" VARCHAR
);
COMMENT ON TABLE insight.citation IS '某项分析的一份依据或反证';
COMMENT ON COLUMN insight.citation."id" IS '本表稳定记录号';
COMMENT ON COLUMN insight.citation."step_id" IS '分析步骤';
COMMENT ON COLUMN insight.citation."source_table" IS '来源表';
COMMENT ON COLUMN insight.citation."source_id" IS '记录编号';
COMMENT ON COLUMN insight.citation."kind" IS '证据角色';
COMMENT ON COLUMN insight.citation."locator" IS '受控定位';

CREATE TABLE insight.status_event (
    "id" VARCHAR PRIMARY KEY,
    "finding_id" VARCHAR NOT NULL REFERENCES insight.finding(id),
    "changed_at" TIMESTAMPTZ NOT NULL,
    "state" VARCHAR NOT NULL,
    "reason" VARCHAR NOT NULL,
    "review_ref" VARCHAR
);
COMMENT ON TABLE insight.status_event IS '同一事项的一次跟踪变化';
COMMENT ON COLUMN insight.status_event."id" IS '本表稳定记录号';
COMMENT ON COLUMN insight.status_event."finding_id" IS '洞察';
COMMENT ON COLUMN insight.status_event."changed_at" IS '变化时刻';
COMMENT ON COLUMN insight.status_event."state" IS '跟踪解除延期或重开';
COMMENT ON COLUMN insight.status_event."reason" IS '变化依据';
COMMENT ON COLUMN insight.status_event."review_ref" IS '管理复查';

COMMIT;
