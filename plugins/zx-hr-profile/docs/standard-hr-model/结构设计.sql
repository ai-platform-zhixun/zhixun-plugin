-- 标准人力 DuckDB 结构设计 V1.1。仅在全新空环境执行，遇已有同名结构即失败。
BEGIN TRANSACTION;
CREATE SCHEMA ingest;
CREATE SCHEMA core;
CREATE SCHEMA mart;
CREATE SCHEMA feature;
CREATE SCHEMA insight;

CREATE TABLE ingest.release (
    "id" VARCHAR PRIMARY KEY,
    "model" VARCHAR NOT NULL,
    "mapping" VARCHAR NOT NULL,
    "dictionary" VARCHAR NOT NULL,
    "basis" DATE NOT NULL,
    "cutoff" TIMESTAMPTZ NOT NULL,
    "built_at" TIMESTAMPTZ NOT NULL,
    "zone" VARCHAR NOT NULL,
    "scope" VARCHAR NOT NULL,
    "prev_id" VARCHAR,
    "singleton" INTEGER NOT NULL,
    UNIQUE ("basis", "scope"),
    CHECK (singleton = 1),
    UNIQUE ("singleton")
);
COMMENT ON TABLE ingest.release IS '一个候选文件的一条版本声明';
COMMENT ON COLUMN ingest.release."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.release."model" IS '模型版本';
COMMENT ON COLUMN ingest.release."mapping" IS '映射版本';
COMMENT ON COLUMN ingest.release."dictionary" IS '语义版本';
COMMENT ON COLUMN ingest.release."basis" IS '业务基准日';
COMMENT ON COLUMN ingest.release."cutoff" IS '全局资料截止时刻';
COMMENT ON COLUMN ingest.release."built_at" IS '构建时刻';
COMMENT ON COLUMN ingest.release."zone" IS '业务时区';
COMMENT ON COLUMN ingest.release."scope" IS '授权数据范围';
COMMENT ON COLUMN ingest.release."prev_id" IS '前版编号';
COMMENT ON COLUMN ingest.release."singleton" IS '文件单例固定为1';

CREATE TABLE ingest.batch (
    "id" VARCHAR PRIMARY KEY,
    "release_id" VARCHAR NOT NULL REFERENCES ingest.release(id),
    "source" VARCHAR NOT NULL,
    "dataset" VARCHAR NOT NULL,
    "slice_key" VARCHAR NOT NULL,
    "mode" VARCHAR NOT NULL,
    "watermark" VARCHAR NOT NULL,
    "prior_watermark" VARCHAR,
    "as_of" TIMESTAMPTZ NOT NULL,
    "fetched_at" TIMESTAMPTZ NOT NULL,
    "schema_rev" VARCHAR NOT NULL,
    "digest" VARCHAR NOT NULL,
    "row_count" INTEGER NOT NULL,
    UNIQUE ("source", "dataset", "slice_key", "watermark"),
    CHECK (mode IN ('FULL','DELTA','CARRY')),
    CHECK ("row_count" >= 0)
);
COMMENT ON TABLE ingest.batch IS '一个源对象的一次抽取';
COMMENT ON COLUMN ingest.batch."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.batch."release_id" IS '发布版';
COMMENT ON COLUMN ingest.batch."source" IS '来源系统';
COMMENT ON COLUMN ingest.batch."dataset" IS '源对象';
COMMENT ON COLUMN ingest.batch."slice_key" IS '分区或范围';
COMMENT ON COLUMN ingest.batch."mode" IS '抽取方式';
COMMENT ON COLUMN ingest.batch."watermark" IS '本次游标';
COMMENT ON COLUMN ingest.batch."prior_watermark" IS '上次游标';
COMMENT ON COLUMN ingest.batch."as_of" IS '源截止';
COMMENT ON COLUMN ingest.batch."fetched_at" IS '抽取时刻';
COMMENT ON COLUMN ingest.batch."schema_rev" IS '源结构版';
COMMENT ON COLUMN ingest.batch."digest" IS '输入摘要';
COMMENT ON COLUMN ingest.batch."row_count" IS '输入行数';

CREATE TABLE ingest.source_row (
    "id" VARCHAR PRIMARY KEY,
    "batch_id" VARCHAR NOT NULL REFERENCES ingest.batch(id),
    "source_key" VARCHAR NOT NULL,
    "revision" VARCHAR NOT NULL,
    "op" VARCHAR NOT NULL,
    "changed_at" TIMESTAMPTZ,
    "digest" VARCHAR NOT NULL,
    "payload" JSON,
    "locator" VARCHAR,
    "access_class" VARCHAR NOT NULL,
    UNIQUE ("batch_id", "source_key", "revision"),
    CHECK (op IN ('UPSERT','DELETE') AND (op='DELETE' OR payload IS NOT NULL OR locator IS NOT NULL))
);
COMMENT ON TABLE ingest.source_row IS '一条源记录的一次修订';
COMMENT ON COLUMN ingest.source_row."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.source_row."batch_id" IS '来源批';
COMMENT ON COLUMN ingest.source_row."source_key" IS '源记录键';
COMMENT ON COLUMN ingest.source_row."revision" IS '源修订';
COMMENT ON COLUMN ingest.source_row."op" IS '动作';
COMMENT ON COLUMN ingest.source_row."changed_at" IS '源变更时刻';
COMMENT ON COLUMN ingest.source_row."digest" IS '内容摘要';
COMMENT ON COLUMN ingest.source_row."payload" IS '获准保留的原值';
COMMENT ON COLUMN ingest.source_row."locator" IS '外部受控定位符';
COMMENT ON COLUMN ingest.source_row."access_class" IS '密级';

CREATE TABLE ingest.identity_map (
    "id" VARCHAR PRIMARY KEY,
    "source" VARCHAR NOT NULL,
    "namespace" VARCHAR NOT NULL,
    "source_key" VARCHAR NOT NULL,
    "target_type" VARCHAR NOT NULL,
    "target_id" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "decision" VARCHAR NOT NULL,
    UNIQUE ("source", "namespace", "source_key", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE ingest.identity_map IS '来源编号与标准实体的有效映射';
COMMENT ON COLUMN ingest.identity_map."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.identity_map."source" IS '系统';
COMMENT ON COLUMN ingest.identity_map."namespace" IS '实体命名空间';
COMMENT ON COLUMN ingest.identity_map."source_key" IS '来源业务号';
COMMENT ON COLUMN ingest.identity_map."target_type" IS '标准实体表';
COMMENT ON COLUMN ingest.identity_map."target_id" IS '稳定实体号';
COMMENT ON COLUMN ingest.identity_map."from_on" IS '起日';
COMMENT ON COLUMN ingest.identity_map."until_on" IS '止界';
COMMENT ON COLUMN ingest.identity_map."decision" IS '映射依据';

CREATE TABLE ingest.code_map (
    "id" VARCHAR PRIMARY KEY,
    "source" VARCHAR NOT NULL,
    "field_key" VARCHAR NOT NULL,
    "raw_value" VARCHAR NOT NULL,
    "code_set" VARCHAR NOT NULL,
    "code" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    UNIQUE ("source", "field_key", "raw_value", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE ingest.code_map IS '一个源枚举到标准枚举的有效映射';
COMMENT ON COLUMN ingest.code_map."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.code_map."source" IS '来源系统';
COMMENT ON COLUMN ingest.code_map."field_key" IS '源字段';
COMMENT ON COLUMN ingest.code_map."raw_value" IS '原编码';
COMMENT ON COLUMN ingest.code_map."code_set" IS '目标字典';
COMMENT ON COLUMN ingest.code_map."code" IS '目标码';
COMMENT ON COLUMN ingest.code_map."from_on" IS '起日';
COMMENT ON COLUMN ingest.code_map."until_on" IS '止界';

CREATE TABLE ingest.lineage (
    "id" VARCHAR PRIMARY KEY,
    "rule_rev" VARCHAR NOT NULL,
    "note" VARCHAR
);
COMMENT ON TABLE ingest.lineage IS '一组加工证据';
COMMENT ON COLUMN ingest.lineage."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.lineage."rule_rev" IS '转换规则版本';
COMMENT ON COLUMN ingest.lineage."note" IS '更正或合并说明';

CREATE TABLE ingest.lineage_input (
    "id" VARCHAR PRIMARY KEY,
    "lineage_id" VARCHAR NOT NULL REFERENCES ingest.lineage(id),
    "row_id" VARCHAR NOT NULL REFERENCES ingest.source_row(id),
    "purpose" VARCHAR NOT NULL,
    UNIQUE ("lineage_id", "row_id", "purpose")
);
COMMENT ON TABLE ingest.lineage_input IS '一条标准记录的一项输入依据';
COMMENT ON COLUMN ingest.lineage_input."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.lineage_input."lineage_id" IS '证据组';
COMMENT ON COLUMN ingest.lineage_input."row_id" IS '输入修订';
COMMENT ON COLUMN ingest.lineage_input."purpose" IS '主来源或补证';

CREATE TABLE ingest.quality_issue (
    "id" VARCHAR PRIMARY KEY,
    "batch_id" VARCHAR NOT NULL REFERENCES ingest.batch(id),
    "row_id" VARCHAR REFERENCES ingest.source_row(id),
    "rule_code" VARCHAR NOT NULL,
    "severity" VARCHAR NOT NULL,
    "impact" VARCHAR NOT NULL,
    "disposition" VARCHAR NOT NULL,
    "evidence" VARCHAR,
    CHECK (severity IN ('BLOCK','WARN'))
);
COMMENT ON TABLE ingest.quality_issue IS '一次校验发现的一项例外';
COMMENT ON COLUMN ingest.quality_issue."id" IS '本表稳定记录号';
COMMENT ON COLUMN ingest.quality_issue."batch_id" IS '批次';
COMMENT ON COLUMN ingest.quality_issue."row_id" IS '输入行';
COMMENT ON COLUMN ingest.quality_issue."rule_code" IS '规则';
COMMENT ON COLUMN ingest.quality_issue."severity" IS '严重性';
COMMENT ON COLUMN ingest.quality_issue."impact" IS '波及范围';
COMMENT ON COLUMN ingest.quality_issue."disposition" IS '处理状态';
COMMENT ON COLUMN ingest.quality_issue."evidence" IS '受控证据定位';

CREATE TABLE core.code_value (
    "id" VARCHAR PRIMARY KEY,
    "code_set" VARCHAR NOT NULL,
    "code" VARCHAR NOT NULL,
    "label" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("code_set", "code", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.code_value IS '一个标准枚举值的一次有效版本';
COMMENT ON COLUMN core.code_value."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.code_value."code_set" IS '字典';
COMMENT ON COLUMN core.code_value."code" IS '码';
COMMENT ON COLUMN core.code_value."label" IS '中文名';
COMMENT ON COLUMN core.code_value."from_on" IS '起日';
COMMENT ON COLUMN core.code_value."until_on" IS '止界';
COMMENT ON COLUMN core.code_value."lineage_id" IS '转换证据组';

CREATE TABLE core.org (
    "id" VARCHAR PRIMARY KEY,
    "org_code" VARCHAR NOT NULL,
    "kind" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("org_code")
);
COMMENT ON TABLE core.org IS '一个独立组织身份';
COMMENT ON COLUMN core.org."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.org."org_code" IS '稳定组织号';
COMMENT ON COLUMN core.org."kind" IS '集团本部单位部门或团队';
COMMENT ON COLUMN core.org."lineage_id" IS '转换证据组';

CREATE TABLE core.org_version (
    "id" VARCHAR PRIMARY KEY,
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "name" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "state" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("org_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.org_version IS '一段生效的组织信息';
COMMENT ON COLUMN core.org_version."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.org_version."org_id" IS '组织';
COMMENT ON COLUMN core.org_version."name" IS '正式名称';
COMMENT ON COLUMN core.org_version."from_on" IS '起日';
COMMENT ON COLUMN core.org_version."until_on" IS '止界';
COMMENT ON COLUMN core.org_version."state" IS '状态';
COMMENT ON COLUMN core.org_version."lineage_id" IS '转换证据组';

CREATE TABLE core.org_relation (
    "id" VARCHAR PRIMARY KEY,
    "child_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "parent_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "kind" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("child_id", "parent_id", "kind", "from_on"),
    CHECK (child_id<>parent_id),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.org_relation IS '两组织的一种生效关系';
COMMENT ON COLUMN core.org_relation."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.org_relation."child_id" IS '下级或承接方';
COMMENT ON COLUMN core.org_relation."parent_id" IS '上级或原组织';
COMMENT ON COLUMN core.org_relation."kind" IS '行政专业服务或承接';
COMMENT ON COLUMN core.org_relation."from_on" IS '起日';
COMMENT ON COLUMN core.org_relation."until_on" IS '止界';
COMMENT ON COLUMN core.org_relation."lineage_id" IS '转换证据组';

CREATE TABLE core.duty (
    "id" VARCHAR PRIMARY KEY,
    "duty_code" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "scope" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("duty_code")
);
COMMENT ON TABLE core.duty IS '一项可核验职责';
COMMENT ON COLUMN core.duty."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.duty."duty_code" IS '职责号';
COMMENT ON COLUMN core.duty."title" IS '职责';
COMMENT ON COLUMN core.duty."scope" IS '交付边界';
COMMENT ON COLUMN core.duty."lineage_id" IS '转换证据组';

CREATE TABLE core.org_duty (
    "id" VARCHAR PRIMARY KEY,
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "beneficiary_id" VARCHAR REFERENCES core.org(id),
    "role_code" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.org_duty IS '一个组织的一段职责';
COMMENT ON COLUMN core.org_duty."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.org_duty."org_id" IS '责任方';
COMMENT ON COLUMN core.org_duty."duty_id" IS '职责';
COMMENT ON COLUMN core.org_duty."beneficiary_id" IS '服务对象';
COMMENT ON COLUMN core.org_duty."role_code" IS '主责或协同';
COMMENT ON COLUMN core.org_duty."from_on" IS '起日';
COMMENT ON COLUMN core.org_duty."until_on" IS '止界';
COMMENT ON COLUMN core.org_duty."lineage_id" IS '转换证据组';

CREATE TABLE core.job (
    "id" VARCHAR PRIMARY KEY,
    "job_code" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("job_code")
);
COMMENT ON TABLE core.job IS '一类岗位';
COMMENT ON COLUMN core.job."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.job."job_code" IS '岗位类别号';
COMMENT ON COLUMN core.job."lineage_id" IS '转换证据组';

CREATE TABLE core.job_version (
    "id" VARCHAR PRIMARY KEY,
    "job_id" VARCHAR NOT NULL REFERENCES core.job(id),
    "title" VARCHAR NOT NULL,
    "family" VARCHAR NOT NULL,
    "track" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("job_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.job_version IS '一类岗位的一段定义';
COMMENT ON COLUMN core.job_version."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.job_version."job_id" IS '岗位类别';
COMMENT ON COLUMN core.job_version."title" IS '岗位名称';
COMMENT ON COLUMN core.job_version."family" IS '岗位族';
COMMENT ON COLUMN core.job_version."track" IS '职级序列';
COMMENT ON COLUMN core.job_version."from_on" IS '起日';
COMMENT ON COLUMN core.job_version."until_on" IS '止界';
COMMENT ON COLUMN core.job_version."lineage_id" IS '转换证据组';

CREATE TABLE core.post (
    "id" VARCHAR PRIMARY KEY,
    "post_code" VARCHAR NOT NULL,
    "job_id" VARCHAR NOT NULL REFERENCES core.job(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE (id, org_id, job_id),
    UNIQUE ("post_code"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.post IS '一个独立岗位位置含空岗';
COMMENT ON COLUMN core.post."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.post."post_code" IS '位置编号';
COMMENT ON COLUMN core.post."job_id" IS '岗位类别';
COMMENT ON COLUMN core.post."org_id" IS '所属组织';
COMMENT ON COLUMN core.post."from_on" IS '起日';
COMMENT ON COLUMN core.post."until_on" IS '止界';
COMMENT ON COLUMN core.post."lineage_id" IS '转换证据组';

CREATE TABLE core.job_duty (
    "id" VARCHAR PRIMARY KEY,
    "job_id" VARCHAR NOT NULL REFERENCES core.job(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "critical" BOOLEAN,
    "basis" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("job_id", "duty_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.job_duty IS '一个岗位类别的通用职责';
COMMENT ON COLUMN core.job_duty."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.job_duty."job_id" IS '岗位类别';
COMMENT ON COLUMN core.job_duty."duty_id" IS '职责';
COMMENT ON COLUMN core.job_duty."critical" IS '是否关键';
COMMENT ON COLUMN core.job_duty."basis" IS '核准依据';
COMMENT ON COLUMN core.job_duty."from_on" IS '起日';
COMMENT ON COLUMN core.job_duty."until_on" IS '止界';
COMMENT ON COLUMN core.job_duty."lineage_id" IS '转换证据组';

CREATE TABLE core.org_job_duty (
    "id" VARCHAR PRIMARY KEY,
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "job_id" VARCHAR NOT NULL REFERENCES core.job(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "effect" VARCHAR NOT NULL,
    "critical" BOOLEAN,
    "basis" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("org_id", "job_id", "duty_id", "from_on"),
    CHECK ((effect='APPLY' OR (effect='EXCLUDE' AND critical IS NULL))),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.org_job_duty IS '组织对岗位类别的一项职责差异';
COMMENT ON COLUMN core.org_job_duty."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.org_job_duty."org_id" IS '组织';
COMMENT ON COLUMN core.org_job_duty."job_id" IS '岗位类别';
COMMENT ON COLUMN core.org_job_duty."duty_id" IS '职责';
COMMENT ON COLUMN core.org_job_duty."effect" IS '适用或排除';
COMMENT ON COLUMN core.org_job_duty."critical" IS '是否关键';
COMMENT ON COLUMN core.org_job_duty."basis" IS '核准依据';
COMMENT ON COLUMN core.org_job_duty."from_on" IS '起日';
COMMENT ON COLUMN core.org_job_duty."until_on" IS '止界';
COMMENT ON COLUMN core.org_job_duty."lineage_id" IS '转换证据组';

CREATE TABLE core.post_duty (
    "id" VARCHAR PRIMARY KEY,
    "post_id" VARCHAR NOT NULL REFERENCES core.post(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "effect" VARCHAR NOT NULL,
    "critical" BOOLEAN,
    "basis" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("post_id", "duty_id", "from_on"),
    CHECK ((effect='APPLY' OR (effect='EXCLUDE' AND critical IS NULL))),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.post_duty IS '具体位置的一项职责差异';
COMMENT ON COLUMN core.post_duty."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.post_duty."post_id" IS '岗位位置';
COMMENT ON COLUMN core.post_duty."duty_id" IS '职责';
COMMENT ON COLUMN core.post_duty."effect" IS '适用或排除';
COMMENT ON COLUMN core.post_duty."critical" IS '是否关键';
COMMENT ON COLUMN core.post_duty."basis" IS '核准依据';
COMMENT ON COLUMN core.post_duty."from_on" IS '起日';
COMMENT ON COLUMN core.post_duty."until_on" IS '止界';
COMMENT ON COLUMN core.post_duty."lineage_id" IS '转换证据组';

CREATE TABLE core.establishment (
    "id" VARCHAR PRIMARY KEY,
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "job_id" VARCHAR NOT NULL REFERENCES core.job(id),
    "approved" DECIMAL(20,6) NOT NULL,
    "unit" VARCHAR NOT NULL,
    "approval" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("org_id", "job_id", "unit", "from_on"),
    CHECK (unit IN ('HEAD','FTE')),
    CHECK (from_on < until_on),
    CHECK ("approved" >= 0)
);
COMMENT ON TABLE core.establishment IS '组织某类岗位的一段核准额度';
COMMENT ON COLUMN core.establishment."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.establishment."org_id" IS '组织';
COMMENT ON COLUMN core.establishment."job_id" IS '岗位类别';
COMMENT ON COLUMN core.establishment."approved" IS '核准数量';
COMMENT ON COLUMN core.establishment."unit" IS '人头或全时当量';
COMMENT ON COLUMN core.establishment."approval" IS '批准依据';
COMMENT ON COLUMN core.establishment."from_on" IS '起日';
COMMENT ON COLUMN core.establishment."until_on" IS '止界';
COMMENT ON COLUMN core.establishment."lineage_id" IS '转换证据组';

CREATE TABLE core.vacancy (
    "id" VARCHAR PRIMARY KEY,
    "post_id" VARCHAR NOT NULL REFERENCES core.post(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "reason" VARCHAR NOT NULL,
    "need_by" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.vacancy IS '一次已核空岗';
COMMENT ON COLUMN core.vacancy."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.vacancy."post_id" IS '位置';
COMMENT ON COLUMN core.vacancy."from_on" IS '起日';
COMMENT ON COLUMN core.vacancy."until_on" IS '止界';
COMMENT ON COLUMN core.vacancy."reason" IS '原因';
COMMENT ON COLUMN core.vacancy."need_by" IS '最迟到岗日';
COMMENT ON COLUMN core.vacancy."lineage_id" IS '转换证据组';

CREATE TABLE core.person (
    "id" VARCHAR PRIMARY KEY,
    "person_no" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_no")
);
COMMENT ON TABLE core.person IS '一个自然人在本授权范围的稳定身份';
COMMENT ON COLUMN core.person."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.person."person_no" IS '内部替代编号';
COMMENT ON COLUMN core.person."lineage_id" IS '转换证据组';

CREATE TABLE core.person_version (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "display_name" VARCHAR,
    "birth_date" DATE,
    "sex_code" VARCHAR,
    "work_start" DATE,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.person_version IS '一段获准使用的个人信息';
COMMENT ON COLUMN core.person_version."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.person_version."person_id" IS '人员';
COMMENT ON COLUMN core.person_version."display_name" IS '授权称谓';
COMMENT ON COLUMN core.person_version."birth_date" IS '出生日期';
COMMENT ON COLUMN core.person_version."sex_code" IS '性别';
COMMENT ON COLUMN core.person_version."work_start" IS '参加工作日';
COMMENT ON COLUMN core.person_version."from_on" IS '起日';
COMMENT ON COLUMN core.person_version."until_on" IS '止界';
COMMENT ON COLUMN core.person_version."lineage_id" IS '转换证据组';

CREATE TABLE core.employment (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "employer_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "staff_no" VARCHAR NOT NULL,
    "relation_type" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "exit_reason" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("employer_id", "staff_no", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.employment IS '一段劳动关系含离职及再入职';
COMMENT ON COLUMN core.employment."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.employment."person_id" IS '人员';
COMMENT ON COLUMN core.employment."employer_id" IS '用人单位';
COMMENT ON COLUMN core.employment."staff_no" IS '该次工号';
COMMENT ON COLUMN core.employment."relation_type" IS '用工类型';
COMMENT ON COLUMN core.employment."from_on" IS '入职日';
COMMENT ON COLUMN core.employment."until_on" IS '离开后首日';
COMMENT ON COLUMN core.employment."exit_reason" IS '离开原因';
COMMENT ON COLUMN core.employment."lineage_id" IS '转换证据组';

CREATE TABLE core.admin_affiliation (
    "id" VARCHAR PRIMARY KEY,
    "employment_id" VARCHAR NOT NULL REFERENCES core.employment(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("employment_id", "org_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.admin_affiliation IS '一段劳动关系的行政归属';
COMMENT ON COLUMN core.admin_affiliation."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.admin_affiliation."employment_id" IS '劳动关系';
COMMENT ON COLUMN core.admin_affiliation."org_id" IS '正式行政组织';
COMMENT ON COLUMN core.admin_affiliation."from_on" IS '起日';
COMMENT ON COLUMN core.admin_affiliation."until_on" IS '止界';
COMMENT ON COLUMN core.admin_affiliation."lineage_id" IS '转换证据组';

CREATE TABLE core.secondment (
    "id" VARCHAR PRIMARY KEY,
    "employment_id" VARCHAR NOT NULL REFERENCES core.employment(id),
    "origin_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "host_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "state" VARCHAR NOT NULL,
    "basis" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE (id, employment_id, host_id),
    UNIQUE ("employment_id", "basis"),
    CHECK (origin_id<>host_id AND state IN ('PLANNED','APPROVED','REVOKED')),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.secondment IS '一段独立的借调安排';
COMMENT ON COLUMN core.secondment."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.secondment."employment_id" IS '劳动关系';
COMMENT ON COLUMN core.secondment."origin_id" IS '派出组织';
COMMENT ON COLUMN core.secondment."host_id" IS '接收组织';
COMMENT ON COLUMN core.secondment."from_on" IS '起日';
COMMENT ON COLUMN core.secondment."until_on" IS '止界';
COMMENT ON COLUMN core.secondment."state" IS '计划批准或撤销';
COMMENT ON COLUMN core.secondment."basis" IS '来源单据号';
COMMENT ON COLUMN core.secondment."lineage_id" IS '转换证据组';

CREATE TABLE core.assignment (
    "id" VARCHAR PRIMARY KEY,
    "employment_id" VARCHAR NOT NULL REFERENCES core.employment(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "job_id" VARCHAR NOT NULL REFERENCES core.job(id),
    "post_id" VARCHAR REFERENCES core.post(id),
    "kind" VARCHAR NOT NULL,
    "share" DECIMAL(12,9),
    "secondment_id" VARCHAR REFERENCES core.secondment(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    FOREIGN KEY (post_id, org_id, job_id) REFERENCES core.post(id, org_id, job_id),
    FOREIGN KEY (secondment_id, employment_id, org_id) REFERENCES core.secondment(id, employment_id, host_id),
    CHECK (kind IN ('PRIMARY','SECONDARY')),
    CHECK (from_on < until_on),
    CHECK ("share" BETWEEN 0 AND 1)
);
COMMENT ON TABLE core.assignment IS '一段组织岗位类别任职可指定位置';
COMMENT ON COLUMN core.assignment."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.assignment."employment_id" IS '劳动关系';
COMMENT ON COLUMN core.assignment."org_id" IS '任职组织';
COMMENT ON COLUMN core.assignment."job_id" IS '岗位类别';
COMMENT ON COLUMN core.assignment."post_id" IS '具体位置';
COMMENT ON COLUMN core.assignment."kind" IS '主岗或兼岗';
COMMENT ON COLUMN core.assignment."share" IS '投入份额';
COMMENT ON COLUMN core.assignment."secondment_id" IS '所属借调安排';
COMMENT ON COLUMN core.assignment."from_on" IS '起日';
COMMENT ON COLUMN core.assignment."until_on" IS '止界';
COMMENT ON COLUMN core.assignment."lineage_id" IS '转换证据组';

CREATE TABLE core.reporting (
    "id" VARCHAR PRIMARY KEY,
    "member_id" VARCHAR NOT NULL REFERENCES core.assignment(id),
    "manager_id" VARCHAR NOT NULL REFERENCES core.assignment(id),
    "kind" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("member_id", "manager_id", "kind", "from_on"),
    CHECK (member_id<>manager_id),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.reporting IS '主管与下属的有效管理关系';
COMMENT ON COLUMN core.reporting."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.reporting."member_id" IS '下属任职';
COMMENT ON COLUMN core.reporting."manager_id" IS '主管任职';
COMMENT ON COLUMN core.reporting."kind" IS '管理或专业关系';
COMMENT ON COLUMN core.reporting."from_on" IS '起日';
COMMENT ON COLUMN core.reporting."until_on" IS '止界';
COMMENT ON COLUMN core.reporting."lineage_id" IS '转换证据组';

CREATE TABLE core.grade_history (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "track" VARCHAR NOT NULL,
    "grade" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "basis" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "track", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.grade_history IS '一段职级记录';
COMMENT ON COLUMN core.grade_history."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.grade_history."person_id" IS '人员';
COMMENT ON COLUMN core.grade_history."track" IS '序列';
COMMENT ON COLUMN core.grade_history."grade" IS '职级';
COMMENT ON COLUMN core.grade_history."from_on" IS '起日';
COMMENT ON COLUMN core.grade_history."until_on" IS '止界';
COMMENT ON COLUMN core.grade_history."basis" IS '批准依据';
COMMENT ON COLUMN core.grade_history."lineage_id" IS '转换证据组';

CREATE TABLE core.experience (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "employer" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "specialty" VARCHAR,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.experience IS '一段职业经历';
COMMENT ON COLUMN core.experience."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.experience."person_id" IS '人员';
COMMENT ON COLUMN core.experience."employer" IS '机构名称';
COMMENT ON COLUMN core.experience."title" IS '角色';
COMMENT ON COLUMN core.experience."specialty" IS '方向';
COMMENT ON COLUMN core.experience."from_on" IS '起日';
COMMENT ON COLUMN core.experience."until_on" IS '止界';
COMMENT ON COLUMN core.experience."lineage_id" IS '转换证据组';

CREATE TABLE core.movement (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "kind" VARCHAR NOT NULL,
    "old_assignment" VARCHAR REFERENCES core.assignment(id),
    "new_assignment" VARCHAR REFERENCES core.assignment(id),
    "effective_on" DATE NOT NULL,
    "reason" VARCHAR,
    "state" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.movement IS '一次已登记人事变动';
COMMENT ON COLUMN core.movement."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.movement."person_id" IS '人员';
COMMENT ON COLUMN core.movement."kind" IS '变动类型';
COMMENT ON COLUMN core.movement."old_assignment" IS '原任职';
COMMENT ON COLUMN core.movement."new_assignment" IS '新任职';
COMMENT ON COLUMN core.movement."effective_on" IS '生效日';
COMMENT ON COLUMN core.movement."reason" IS '事由';
COMMENT ON COLUMN core.movement."state" IS '生效或撤销';
COMMENT ON COLUMN core.movement."lineage_id" IS '转换证据组';

CREATE TABLE core.education (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "school" VARCHAR,
    "major" VARCHAR,
    "education_level" VARCHAR,
    "degree" VARCHAR,
    "awarded_on" DATE,
    "start_on" DATE,
    "finish_on" DATE,
    "verified" BOOLEAN,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.education IS '一段教育经历';
COMMENT ON COLUMN core.education."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.education."person_id" IS '人员';
COMMENT ON COLUMN core.education."school" IS '院校';
COMMENT ON COLUMN core.education."major" IS '专业';
COMMENT ON COLUMN core.education."education_level" IS '学历';
COMMENT ON COLUMN core.education."degree" IS '学位';
COMMENT ON COLUMN core.education."awarded_on" IS '授予日';
COMMENT ON COLUMN core.education."start_on" IS '入学日';
COMMENT ON COLUMN core.education."finish_on" IS '结业日';
COMMENT ON COLUMN core.education."verified" IS '认证结果';
COMMENT ON COLUMN core.education."lineage_id" IS '转换证据组';

CREATE TABLE core.skill (
    "id" VARCHAR PRIMARY KEY,
    "skill_code" VARCHAR NOT NULL,
    "name" VARCHAR NOT NULL,
    "family" VARCHAR NOT NULL,
    "scale" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("skill_code")
);
COMMENT ON TABLE core.skill IS '一项标准能力';
COMMENT ON COLUMN core.skill."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.skill."skill_code" IS '专业技能号';
COMMENT ON COLUMN core.skill."name" IS '名称';
COMMENT ON COLUMN core.skill."family" IS '专业类别';
COMMENT ON COLUMN core.skill."scale" IS '等级标准';
COMMENT ON COLUMN core.skill."lineage_id" IS '转换证据组';

CREATE TABLE core.requirement (
    "id" VARCHAR PRIMARY KEY,
    "job_id" VARCHAR NOT NULL REFERENCES core.job(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "skill_id" VARCHAR NOT NULL REFERENCES core.skill(id),
    "min_level" VARCHAR,
    "credential_type" VARCHAR,
    "test_method" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.requirement IS '一段岗位职责的能力要求';
COMMENT ON COLUMN core.requirement."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.requirement."job_id" IS '岗位类别';
COMMENT ON COLUMN core.requirement."duty_id" IS '职责';
COMMENT ON COLUMN core.requirement."skill_id" IS '技能';
COMMENT ON COLUMN core.requirement."min_level" IS '最低等级';
COMMENT ON COLUMN core.requirement."credential_type" IS '必要证书';
COMMENT ON COLUMN core.requirement."test_method" IS '验证方式';
COMMENT ON COLUMN core.requirement."from_on" IS '起日';
COMMENT ON COLUMN core.requirement."until_on" IS '止界';
COMMENT ON COLUMN core.requirement."lineage_id" IS '转换证据组';

CREATE TABLE core.credential (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "credential_type" VARCHAR NOT NULL,
    "number_token" VARCHAR NOT NULL,
    "issuer" VARCHAR,
    "level_code" VARCHAR,
    "issued_on" DATE,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.credential IS '一张证照';
COMMENT ON COLUMN core.credential."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.credential."person_id" IS '人员';
COMMENT ON COLUMN core.credential."credential_type" IS '类别';
COMMENT ON COLUMN core.credential."number_token" IS '替代证书号';
COMMENT ON COLUMN core.credential."issuer" IS '发证单位';
COMMENT ON COLUMN core.credential."level_code" IS '等级';
COMMENT ON COLUMN core.credential."issued_on" IS '颁发日';
COMMENT ON COLUMN core.credential."lineage_id" IS '转换证据组';

CREATE TABLE core.credential_period (
    "id" VARCHAR PRIMARY KEY,
    "credential_id" VARCHAR NOT NULL REFERENCES core.credential(id),
    "state" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "expiry_known" BOOLEAN NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("credential_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.credential_period IS '一张证照的一段有效状态';
COMMENT ON COLUMN core.credential_period."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.credential_period."credential_id" IS '证照';
COMMENT ON COLUMN core.credential_period."state" IS '有效暂停过期撤销或未知';
COMMENT ON COLUMN core.credential_period."from_on" IS '起日';
COMMENT ON COLUMN core.credential_period."until_on" IS '止界';
COMMENT ON COLUMN core.credential_period."expiry_known" IS '到期规则是否已核实';
COMMENT ON COLUMN core.credential_period."lineage_id" IS '转换证据组';

CREATE TABLE core.skill_review (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "skill_id" VARCHAR NOT NULL REFERENCES core.skill(id),
    "rating" VARCHAR NOT NULL,
    "method" VARCHAR NOT NULL,
    "assessed_on" DATE NOT NULL,
    "assessor" VARCHAR NOT NULL,
    "evidence_ref" VARCHAR,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.skill_review IS '一次能力评定';
COMMENT ON COLUMN core.skill_review."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.skill_review."person_id" IS '人员';
COMMENT ON COLUMN core.skill_review."skill_id" IS '技能';
COMMENT ON COLUMN core.skill_review."rating" IS '评定等级';
COMMENT ON COLUMN core.skill_review."method" IS '方式';
COMMENT ON COLUMN core.skill_review."assessed_on" IS '日期';
COMMENT ON COLUMN core.skill_review."assessor" IS '评定方';
COMMENT ON COLUMN core.skill_review."evidence_ref" IS '依据';
COMMENT ON COLUMN core.skill_review."lineage_id" IS '转换证据组';

CREATE TABLE core.authorization (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "approval" VARCHAR NOT NULL,
    "state" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.authorization IS '某人承担某职责的一段授权';
COMMENT ON COLUMN core.authorization."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.authorization."person_id" IS '人员';
COMMENT ON COLUMN core.authorization."duty_id" IS '职责';
COMMENT ON COLUMN core.authorization."org_id" IS '授权范围';
COMMENT ON COLUMN core.authorization."from_on" IS '起日';
COMMENT ON COLUMN core.authorization."until_on" IS '止界';
COMMENT ON COLUMN core.authorization."approval" IS '核准号';
COMMENT ON COLUMN core.authorization."state" IS '授权状态';
COMMENT ON COLUMN core.authorization."lineage_id" IS '转换证据组';

CREATE TABLE core.review (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "review_year" INTEGER NOT NULL,
    "scheme" VARCHAR NOT NULL,
    "eligible" BOOLEAN,
    "reason" VARCHAR,
    "grade" VARCHAR,
    "score" DECIMAL(28,8),
    "state" VARCHAR NOT NULL,
    "confirmed_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "review_year", "scheme")
);
COMMENT ON TABLE core.review IS '应考范围中一人一年度一方案';
COMMENT ON COLUMN core.review."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.review."person_id" IS '人员';
COMMENT ON COLUMN core.review."review_year" IS '年度';
COMMENT ON COLUMN core.review."scheme" IS '方案版本';
COMMENT ON COLUMN core.review."eligible" IS '是否应考';
COMMENT ON COLUMN core.review."reason" IS '免考或缺评原因';
COMMENT ON COLUMN core.review."grade" IS '等级';
COMMENT ON COLUMN core.review."score" IS '分值';
COMMENT ON COLUMN core.review."state" IS '结果状态';
COMMENT ON COLUMN core.review."confirmed_on" IS '确认日';
COMMENT ON COLUMN core.review."lineage_id" IS '转换证据组';

CREATE TABLE core.assessment (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "session_key" VARCHAR NOT NULL,
    "indicator" VARCHAR NOT NULL,
    "assessed_on" DATE,
    "scale" VARCHAR NOT NULL,
    "score" DECIMAL(28,8),
    "grade" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "session_key", "indicator")
);
COMMENT ON TABLE core.assessment IS '一人一次测评的一项分项';
COMMENT ON COLUMN core.assessment."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.assessment."person_id" IS '人员';
COMMENT ON COLUMN core.assessment."session_key" IS '测评批号';
COMMENT ON COLUMN core.assessment."indicator" IS '分项';
COMMENT ON COLUMN core.assessment."assessed_on" IS '测评日';
COMMENT ON COLUMN core.assessment."scale" IS '量表版本';
COMMENT ON COLUMN core.assessment."score" IS '得分';
COMMENT ON COLUMN core.assessment."grade" IS '等级';
COMMENT ON COLUMN core.assessment."lineage_id" IS '转换证据组';

CREATE TABLE core.recognition (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "kind" VARCHAR NOT NULL,
    "occurred_on" DATE NOT NULL,
    "level_code" VARCHAR,
    "revoked_on" DATE,
    "evidence_ref" VARCHAR,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.recognition IS '一次奖惩记录';
COMMENT ON COLUMN core.recognition."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.recognition."person_id" IS '人员';
COMMENT ON COLUMN core.recognition."kind" IS '奖惩类型';
COMMENT ON COLUMN core.recognition."occurred_on" IS '发生日';
COMMENT ON COLUMN core.recognition."level_code" IS '等级';
COMMENT ON COLUMN core.recognition."revoked_on" IS '撤销日';
COMMENT ON COLUMN core.recognition."evidence_ref" IS '受限凭据';
COMMENT ON COLUMN core.recognition."lineage_id" IS '转换证据组';

CREATE TABLE core.project (
    "id" VARCHAR PRIMARY KEY,
    "project_code" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("project_code")
);
COMMENT ON TABLE core.project IS '一个项目身份';
COMMENT ON COLUMN core.project."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.project."project_code" IS '项目编号';
COMMENT ON COLUMN core.project."lineage_id" IS '转换证据组';

CREATE TABLE core.project_version (
    "id" VARCHAR PRIMARY KEY,
    "project_id" VARCHAR NOT NULL REFERENCES core.project(id),
    "name" VARCHAR NOT NULL,
    "owner_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "planned_start" DATE,
    "planned_end" DATE,
    "state" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("project_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.project_version IS '项目一次批准版本';
COMMENT ON COLUMN core.project_version."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.project_version."project_id" IS '项目';
COMMENT ON COLUMN core.project_version."name" IS '名称';
COMMENT ON COLUMN core.project_version."owner_id" IS '牵头组织';
COMMENT ON COLUMN core.project_version."planned_start" IS '计划开始';
COMMENT ON COLUMN core.project_version."planned_end" IS '计划截止';
COMMENT ON COLUMN core.project_version."state" IS '状态';
COMMENT ON COLUMN core.project_version."from_on" IS '起日';
COMMENT ON COLUMN core.project_version."until_on" IS '止界';
COMMENT ON COLUMN core.project_version."lineage_id" IS '转换证据组';

CREATE TABLE core.task (
    "id" VARCHAR PRIMARY KEY,
    "task_code" VARCHAR NOT NULL,
    "project_id" VARCHAR REFERENCES core.project(id),
    "parent_key" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("task_code")
);
COMMENT ON TABLE core.task IS '一项工作或可独立验收的任务';
COMMENT ON COLUMN core.task."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.task."task_code" IS '任务编号';
COMMENT ON COLUMN core.task."project_id" IS '所属项目';
COMMENT ON COLUMN core.task."parent_key" IS '上级任务编号';
COMMENT ON COLUMN core.task."lineage_id" IS '转换证据组';

CREATE TABLE core.business_line (
    "id" VARCHAR PRIMARY KEY,
    "line_code" VARCHAR NOT NULL,
    "name" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("line_code")
);
COMMENT ON TABLE core.business_line IS '一条独立的业务条线';
COMMENT ON COLUMN core.business_line."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.business_line."line_code" IS '稳定条线编码';
COMMENT ON COLUMN core.business_line."name" IS '名称';
COMMENT ON COLUMN core.business_line."lineage_id" IS '转换证据组';

CREATE TABLE core.line_link (
    "id" VARCHAR PRIMARY KEY,
    "line_id" VARCHAR NOT NULL REFERENCES core.business_line(id),
    "job_id" VARCHAR REFERENCES core.job(id),
    "org_id" VARCHAR REFERENCES core.org(id),
    "person_id" VARCHAR REFERENCES core.person(id),
    "task_id" VARCHAR REFERENCES core.task(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK ((job_id IS NOT NULL)::INTEGER + (org_id IS NOT NULL)::INTEGER + (person_id IS NOT NULL)::INTEGER + (task_id IS NOT NULL)::INTEGER = 1),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.line_link IS '一条业务条线在一段期间的一个关联对象';
COMMENT ON COLUMN core.line_link."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.line_link."line_id" IS '条线';
COMMENT ON COLUMN core.line_link."job_id" IS '标准岗位类别';
COMMENT ON COLUMN core.line_link."org_id" IS '组织';
COMMENT ON COLUMN core.line_link."person_id" IS '人员';
COMMENT ON COLUMN core.line_link."task_id" IS '任务';
COMMENT ON COLUMN core.line_link."from_on" IS '起日';
COMMENT ON COLUMN core.line_link."until_on" IS '止界';
COMMENT ON COLUMN core.line_link."lineage_id" IS '转换证据组';

CREATE TABLE core.task_version (
    "id" VARCHAR PRIMARY KEY,
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "title" VARCHAR NOT NULL,
    "owner_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "kind" VARCHAR NOT NULL,
    "priority" VARCHAR,
    "due_at" TIMESTAMPTZ,
    "ended_at" TIMESTAMPTZ,
    "state" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("task_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.task_version IS '任务一次生效版本';
COMMENT ON COLUMN core.task_version."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.task_version."task_id" IS '任务';
COMMENT ON COLUMN core.task_version."title" IS '名称';
COMMENT ON COLUMN core.task_version."owner_id" IS '责任组织';
COMMENT ON COLUMN core.task_version."kind" IS '任务类别';
COMMENT ON COLUMN core.task_version."priority" IS '核准优先级';
COMMENT ON COLUMN core.task_version."due_at" IS '承诺时点';
COMMENT ON COLUMN core.task_version."ended_at" IS '实际结束';
COMMENT ON COLUMN core.task_version."state" IS '状态';
COMMENT ON COLUMN core.task_version."from_on" IS '起日';
COMMENT ON COLUMN core.task_version."until_on" IS '止界';
COMMENT ON COLUMN core.task_version."lineage_id" IS '转换证据组';

CREATE TABLE core.task_role (
    "id" VARCHAR PRIMARY KEY,
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "duty_id" VARCHAR REFERENCES core.duty(id),
    "role_code" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.task_role IS '一人承担某任务的一段角色';
COMMENT ON COLUMN core.task_role."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.task_role."task_id" IS '任务';
COMMENT ON COLUMN core.task_role."person_id" IS '人员';
COMMENT ON COLUMN core.task_role."duty_id" IS '职责';
COMMENT ON COLUMN core.task_role."role_code" IS '角色';
COMMENT ON COLUMN core.task_role."from_on" IS '起日';
COMMENT ON COLUMN core.task_role."until_on" IS '止界';
COMMENT ON COLUMN core.task_role."lineage_id" IS '转换证据组';

CREATE TABLE core.project_effort (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "project_id" VARCHAR NOT NULL REFERENCES core.project(id),
    "home_id" VARCHAR REFERENCES core.org(id),
    "service_id" VARCHAR REFERENCES core.org(id),
    "month_on" DATE NOT NULL,
    "role_code" VARCHAR NOT NULL,
    "hours" DECIMAL(20,6) NOT NULL,
    "allocation_key" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "project_id", "month_on", "role_code", "allocation_key"),
    CHECK (day(month_on) = 1),
    CHECK ("hours" >= 0)
);
COMMENT ON TABLE core.project_effort IS '一个人员项目角色月的分摊片段';
COMMENT ON COLUMN core.project_effort."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.project_effort."person_id" IS '人员';
COMMENT ON COLUMN core.project_effort."project_id" IS '项目';
COMMENT ON COLUMN core.project_effort."home_id" IS '当时任职组织';
COMMENT ON COLUMN core.project_effort."service_id" IS '受益组织';
COMMENT ON COLUMN core.project_effort."month_on" IS '月首';
COMMENT ON COLUMN core.project_effort."role_code" IS '角色';
COMMENT ON COLUMN core.project_effort."hours" IS '分摊小时';
COMMENT ON COLUMN core.project_effort."allocation_key" IS '分摊片段号';
COMMENT ON COLUMN core.project_effort."lineage_id" IS '转换证据组';

CREATE TABLE core.deliverable (
    "id" VARCHAR PRIMARY KEY,
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "title" VARCHAR NOT NULL,
    "delivered_on" DATE,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.deliverable IS '一项独立成果';
COMMENT ON COLUMN core.deliverable."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.deliverable."task_id" IS '任务';
COMMENT ON COLUMN core.deliverable."title" IS '成果名';
COMMENT ON COLUMN core.deliverable."delivered_on" IS '交付日';
COMMENT ON COLUMN core.deliverable."lineage_id" IS '转换证据组';

CREATE TABLE core.contributor (
    "id" VARCHAR PRIMARY KEY,
    "deliverable_id" VARCHAR NOT NULL REFERENCES core.deliverable(id),
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "role_code" VARCHAR NOT NULL,
    "contribution_ref" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("deliverable_id", "person_id", "role_code")
);
COMMENT ON TABLE core.contributor IS '一个成果的一名参与者及角色';
COMMENT ON COLUMN core.contributor."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.contributor."deliverable_id" IS '成果';
COMMENT ON COLUMN core.contributor."person_id" IS '人员';
COMMENT ON COLUMN core.contributor."role_code" IS '角色';
COMMENT ON COLUMN core.contributor."contribution_ref" IS '贡献依据';
COMMENT ON COLUMN core.contributor."lineage_id" IS '转换证据组';

CREATE TABLE core.acceptance (
    "id" VARCHAR PRIMARY KEY,
    "deliverable_id" VARCHAR NOT NULL REFERENCES core.deliverable(id),
    "occurred_at" TIMESTAMPTZ NOT NULL,
    "kind" VARCHAR NOT NULL,
    "state" VARCHAR NOT NULL,
    "beneficiary_id" VARCHAR REFERENCES core.org(id),
    "outcome_ref" VARCHAR,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.acceptance IS '一项成果的验收采用或撤回事件';
COMMENT ON COLUMN core.acceptance."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.acceptance."deliverable_id" IS '成果';
COMMENT ON COLUMN core.acceptance."occurred_at" IS '发生时刻';
COMMENT ON COLUMN core.acceptance."kind" IS '事件类型';
COMMENT ON COLUMN core.acceptance."state" IS '结果';
COMMENT ON COLUMN core.acceptance."beneficiary_id" IS '采用方';
COMMENT ON COLUMN core.acceptance."outcome_ref" IS '效果凭据';
COMMENT ON COLUMN core.acceptance."lineage_id" IS '转换证据组';

CREATE TABLE core.evidence (
    "id" VARCHAR PRIMARY KEY,
    "target_table" VARCHAR NOT NULL,
    "target_id" VARCHAR NOT NULL,
    "document_ref" VARCHAR NOT NULL,
    "revision" VARCHAR NOT NULL,
    "location" VARCHAR,
    "access_class" VARCHAR NOT NULL,
    "confirmed" BOOLEAN,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.evidence IS '一项业务事实与授权材料的关联';
COMMENT ON COLUMN core.evidence."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.evidence."target_table" IS '事实表';
COMMENT ON COLUMN core.evidence."target_id" IS '事实编号';
COMMENT ON COLUMN core.evidence."document_ref" IS '受控材料编号';
COMMENT ON COLUMN core.evidence."revision" IS '材料版本';
COMMENT ON COLUMN core.evidence."location" IS '引用位置';
COMMENT ON COLUMN core.evidence."access_class" IS '授权等级';
COMMENT ON COLUMN core.evidence."confirmed" IS '已核实';
COMMENT ON COLUMN core.evidence."lineage_id" IS '转换证据组';

CREATE TABLE core.qualification_test (
    "id" VARCHAR PRIMARY KEY,
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "person_id" VARCHAR REFERENCES core.person(id),
    "org_id" VARCHAR REFERENCES core.org(id),
    "tested_on" DATE NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "assisted" BOOLEAN,
    "reviewer" VARCHAR NOT NULL,
    "expires_on" DATE,
    "evidence_ref" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK ((person_id IS NULL) <> (org_id IS NULL))
);
COMMENT ON TABLE core.qualification_test IS '一次独立操作验证';
COMMENT ON COLUMN core.qualification_test."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.qualification_test."task_id" IS '任务';
COMMENT ON COLUMN core.qualification_test."duty_id" IS '职责';
COMMENT ON COLUMN core.qualification_test."person_id" IS '受验人';
COMMENT ON COLUMN core.qualification_test."org_id" IS '受验团队';
COMMENT ON COLUMN core.qualification_test."tested_on" IS '验证日';
COMMENT ON COLUMN core.qualification_test."passed" IS '是否通过';
COMMENT ON COLUMN core.qualification_test."assisted" IS '是否有人介入';
COMMENT ON COLUMN core.qualification_test."reviewer" IS '验收方';
COMMENT ON COLUMN core.qualification_test."expires_on" IS '失效首日';
COMMENT ON COLUMN core.qualification_test."evidence_ref" IS '证据';
COMMENT ON COLUMN core.qualification_test."lineage_id" IS '转换证据组';

CREATE TABLE core.shift (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "task_id" VARCHAR REFERENCES core.task(id),
    "duty_id" VARCHAR REFERENCES core.duty(id),
    "kind" VARCHAR NOT NULL,
    "from_at" TIMESTAMPTZ NOT NULL,
    "until_at" TIMESTAMPTZ NOT NULL,
    "planned" DECIMAL(20,6) NOT NULL,
    "state" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_at < until_at),
    CHECK ("planned" >= 0)
);
COMMENT ON TABLE core.shift IS '一次排班或预留时段';
COMMENT ON COLUMN core.shift."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.shift."person_id" IS '人员';
COMMENT ON COLUMN core.shift."org_id" IS '安排单位';
COMMENT ON COLUMN core.shift."task_id" IS '任务';
COMMENT ON COLUMN core.shift."duty_id" IS '职责';
COMMENT ON COLUMN core.shift."kind" IS '主岗备岗预留或可调';
COMMENT ON COLUMN core.shift."from_at" IS '开始';
COMMENT ON COLUMN core.shift."until_at" IS '结束';
COMMENT ON COLUMN core.shift."planned" IS '应出勤小时';
COMMENT ON COLUMN core.shift."state" IS '批准状态';
COMMENT ON COLUMN core.shift."lineage_id" IS '转换证据组';

CREATE TABLE core.attendance (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "shift_id" VARCHAR REFERENCES core.shift(id),
    "work_on" DATE NOT NULL,
    "clock_in" TIMESTAMPTZ,
    "clock_out" TIMESTAMPTZ,
    "hours" DECIMAL(20,6),
    "state" VARCHAR NOT NULL,
    "exception_ref" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (clock_in < clock_out),
    CHECK ("hours" >= 0)
);
COMMENT ON TABLE core.attendance IS '一个核算时段的出勤';
COMMENT ON COLUMN core.attendance."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.attendance."person_id" IS '人员';
COMMENT ON COLUMN core.attendance."shift_id" IS '计划班次';
COMMENT ON COLUMN core.attendance."work_on" IS '业务工作日';
COMMENT ON COLUMN core.attendance."clock_in" IS '上班时刻';
COMMENT ON COLUMN core.attendance."clock_out" IS '下班时刻';
COMMENT ON COLUMN core.attendance."hours" IS '核准有效小时';
COMMENT ON COLUMN core.attendance."state" IS '审核状态';
COMMENT ON COLUMN core.attendance."exception_ref" IS '审批例外';
COMMENT ON COLUMN core.attendance."lineage_id" IS '转换证据组';

CREATE TABLE core.absence (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "kind" VARCHAR NOT NULL,
    "from_at" TIMESTAMPTZ NOT NULL,
    "until_at" TIMESTAMPTZ NOT NULL,
    "hours" DECIMAL(20,6) NOT NULL,
    "state" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_at < until_at),
    CHECK ("hours" >= 0)
);
COMMENT ON TABLE core.absence IS '一次假勤占用';
COMMENT ON COLUMN core.absence."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.absence."person_id" IS '人员';
COMMENT ON COLUMN core.absence."kind" IS '假别';
COMMENT ON COLUMN core.absence."from_at" IS '开始';
COMMENT ON COLUMN core.absence."until_at" IS '结束';
COMMENT ON COLUMN core.absence."hours" IS '核准小时';
COMMENT ON COLUMN core.absence."state" IS '审批销假或撤销';
COMMENT ON COLUMN core.absence."lineage_id" IS '转换证据组';

CREATE TABLE core.leave_balance (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "kind" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "quota" DECIMAL(20,6) NOT NULL,
    "used" DECIMAL(20,6) NOT NULL,
    "remaining" DECIMAL(28,8) NOT NULL,
    "unit" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "kind", "from_on"),
    CHECK (from_on < until_on),
    CHECK ("quota" >= 0),
    CHECK ("used" >= 0)
);
COMMENT ON TABLE core.leave_balance IS '一人一假种一个额度周期的核算';
COMMENT ON COLUMN core.leave_balance."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.leave_balance."person_id" IS '人员';
COMMENT ON COLUMN core.leave_balance."kind" IS '假别';
COMMENT ON COLUMN core.leave_balance."from_on" IS '起日';
COMMENT ON COLUMN core.leave_balance."until_on" IS '止界';
COMMENT ON COLUMN core.leave_balance."quota" IS '额度';
COMMENT ON COLUMN core.leave_balance."used" IS '已用';
COMMENT ON COLUMN core.leave_balance."remaining" IS '余额';
COMMENT ON COLUMN core.leave_balance."unit" IS '小时或天';
COMMENT ON COLUMN core.leave_balance."lineage_id" IS '转换证据组';

CREATE TABLE core.trip (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "trip_key" VARCHAR NOT NULL,
    "leg_key" VARCHAR NOT NULL,
    "from_at" TIMESTAMPTZ NOT NULL,
    "until_at" TIMESTAMPTZ NOT NULL,
    "state" VARCHAR NOT NULL,
    "occupies" BOOLEAN,
    "purpose_code" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "trip_key", "leg_key"),
    CHECK (from_at < until_at)
);
COMMENT ON TABLE core.trip IS '一人一行程的一段';
COMMENT ON COLUMN core.trip."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.trip."person_id" IS '人员';
COMMENT ON COLUMN core.trip."trip_key" IS '行程号';
COMMENT ON COLUMN core.trip."leg_key" IS '分段号';
COMMENT ON COLUMN core.trip."from_at" IS '开始';
COMMENT ON COLUMN core.trip."until_at" IS '结束';
COMMENT ON COLUMN core.trip."state" IS '完成取消等状态';
COMMENT ON COLUMN core.trip."occupies" IS '占用工作时段';
COMMENT ON COLUMN core.trip."purpose_code" IS '用途分类';
COMMENT ON COLUMN core.trip."lineage_id" IS '转换证据组';

CREATE TABLE core.work_month (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "month_on" DATE NOT NULL,
    "scheme" VARCHAR NOT NULL,
    "workdays" DECIMAL(20,6),
    "hours" DECIMAL(20,6),
    "standard_hours" DECIMAL(20,6),
    "project_hours" DECIMAL(20,6),
    "study_hours" DECIMAL(20,6),
    "trip_hours" DECIMAL(20,6),
    "leave_hours" DECIMAL(20,6),
    "closed" BOOLEAN NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "month_on", "scheme"),
    CHECK (day(month_on) = 1),
    CHECK ("workdays" >= 0),
    CHECK ("hours" >= 0),
    CHECK ("standard_hours" >= 0),
    CHECK ("project_hours" >= 0),
    CHECK ("study_hours" >= 0),
    CHECK ("trip_hours" >= 0),
    CHECK ("leave_hours" >= 0)
);
COMMENT ON TABLE core.work_month IS '一人一个月一套核算制度的汇总';
COMMENT ON COLUMN core.work_month."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.work_month."person_id" IS '人员';
COMMENT ON COLUMN core.work_month."month_on" IS '月首';
COMMENT ON COLUMN core.work_month."scheme" IS '工时口径';
COMMENT ON COLUMN core.work_month."workdays" IS '实际工作日';
COMMENT ON COLUMN core.work_month."hours" IS '有效工时';
COMMENT ON COLUMN core.work_month."standard_hours" IS '标准工时';
COMMENT ON COLUMN core.work_month."project_hours" IS '项目工时';
COMMENT ON COLUMN core.work_month."study_hours" IS '学习工时';
COMMENT ON COLUMN core.work_month."trip_hours" IS '差旅工时';
COMMENT ON COLUMN core.work_month."leave_hours" IS '请假小时';
COMMENT ON COLUMN core.work_month."closed" IS '是否结算';
COMMENT ON COLUMN core.work_month."lineage_id" IS '转换证据组';

CREATE TABLE core.training (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "session_key" VARCHAR NOT NULL,
    "course" VARCHAR NOT NULL,
    "mentor_id" VARCHAR REFERENCES core.person(id),
    "learned_on" DATE NOT NULL,
    "hours" DECIMAL(20,6),
    "outcome" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("person_id", "session_key"),
    CHECK ("hours" >= 0)
);
COMMENT ON TABLE core.training IS '一人参加一场学习活动';
COMMENT ON COLUMN core.training."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.training."person_id" IS '学员';
COMMENT ON COLUMN core.training."session_key" IS '场次';
COMMENT ON COLUMN core.training."course" IS '课程或带教主题';
COMMENT ON COLUMN core.training."mentor_id" IS '导师';
COMMENT ON COLUMN core.training."learned_on" IS '完成日';
COMMENT ON COLUMN core.training."hours" IS '学时';
COMMENT ON COLUMN core.training."outcome" IS '完成状态';
COMMENT ON COLUMN core.training."lineage_id" IS '转换证据组';

CREATE TABLE core.training_skill (
    "id" VARCHAR PRIMARY KEY,
    "training_id" VARCHAR NOT NULL REFERENCES core.training(id),
    "skill_id" VARCHAR NOT NULL REFERENCES core.skill(id),
    "objective" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("training_id", "skill_id")
);
COMMENT ON TABLE core.training_skill IS '活动覆盖的技能及目标';
COMMENT ON COLUMN core.training_skill."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.training_skill."training_id" IS '活动';
COMMENT ON COLUMN core.training_skill."skill_id" IS '技能';
COMMENT ON COLUMN core.training_skill."objective" IS '培养目标';
COMMENT ON COLUMN core.training_skill."lineage_id" IS '转换证据组';

CREATE TABLE core.practice (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "skill_id" VARCHAR NOT NULL REFERENCES core.skill(id),
    "practiced_on" DATE NOT NULL,
    "role_code" VARCHAR NOT NULL,
    "test_id" VARCHAR REFERENCES core.qualification_test(id),
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.practice IS '一次任务中的一项技能实践';
COMMENT ON COLUMN core.practice."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.practice."person_id" IS '人员';
COMMENT ON COLUMN core.practice."task_id" IS '实际任务';
COMMENT ON COLUMN core.practice."skill_id" IS '技能';
COMMENT ON COLUMN core.practice."practiced_on" IS '实践日';
COMMENT ON COLUMN core.practice."role_code" IS '角色';
COMMENT ON COLUMN core.practice."test_id" IS '独立验证';
COMMENT ON COLUMN core.practice."lineage_id" IS '转换证据组';

CREATE TABLE core.practice_link (
    "id" VARCHAR PRIMARY KEY,
    "training_skill_id" VARCHAR NOT NULL REFERENCES core.training_skill(id),
    "practice_id" VARCHAR NOT NULL REFERENCES core.practice(id),
    "basis" VARCHAR NOT NULL,
    "confirmed" BOOLEAN,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("training_skill_id", "practice_id")
);
COMMENT ON TABLE core.practice_link IS '一段培训与一次实践的匹配';
COMMENT ON COLUMN core.practice_link."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.practice_link."training_skill_id" IS '受训技能';
COMMENT ON COLUMN core.practice_link."practice_id" IS '实践';
COMMENT ON COLUMN core.practice_link."basis" IS '明确关联或规则匹配';
COMMENT ON COLUMN core.practice_link."confirmed" IS '是否核准';
COMMENT ON COLUMN core.practice_link."lineage_id" IS '转换证据组';

CREATE TABLE core.opportunity (
    "id" VARCHAR PRIMARY KEY,
    "training_skill_id" VARCHAR NOT NULL REFERENCES core.training_skill(id),
    "checked_on" DATE NOT NULL,
    "offered" BOOLEAN,
    "reason" VARCHAR,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("training_skill_id", "checked_on")
);
COMMENT ON TABLE core.opportunity IS '一次学习后技能应用机会的核查';
COMMENT ON COLUMN core.opportunity."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.opportunity."training_skill_id" IS '受训技能';
COMMENT ON COLUMN core.opportunity."checked_on" IS '核查日';
COMMENT ON COLUMN core.opportunity."offered" IS '是否获得机会';
COMMENT ON COLUMN core.opportunity."reason" IS '未安排原因';
COMMENT ON COLUMN core.opportunity."lineage_id" IS '转换证据组';

CREATE TABLE core.development_plan (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "kind" VARCHAR NOT NULL,
    "source_post" VARCHAR REFERENCES core.post(id),
    "target_post" VARCHAR REFERENCES core.post(id),
    "objective" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.development_plan IS '一个发展或轮岗事项';
COMMENT ON COLUMN core.development_plan."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.development_plan."person_id" IS '人员';
COMMENT ON COLUMN core.development_plan."kind" IS '轮岗晋升或培养';
COMMENT ON COLUMN core.development_plan."source_post" IS '原岗位';
COMMENT ON COLUMN core.development_plan."target_post" IS '目标岗位';
COMMENT ON COLUMN core.development_plan."objective" IS '目标';
COMMENT ON COLUMN core.development_plan."lineage_id" IS '转换证据组';

CREATE TABLE core.plan_event (
    "id" VARCHAR PRIMARY KEY,
    "plan_id" VARCHAR NOT NULL REFERENCES core.development_plan(id),
    "kind" VARCHAR NOT NULL,
    "occurred_at" TIMESTAMPTZ NOT NULL,
    "planned_on" DATE,
    "movement_id" VARCHAR REFERENCES core.movement(id),
    "reason" VARCHAR,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.plan_event IS '计划审批延期豁免或执行的一次记录';
COMMENT ON COLUMN core.plan_event."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.plan_event."plan_id" IS '计划';
COMMENT ON COLUMN core.plan_event."kind" IS '事件类型';
COMMENT ON COLUMN core.plan_event."occurred_at" IS '办理时刻';
COMMENT ON COLUMN core.plan_event."planned_on" IS '核准安排日';
COMMENT ON COLUMN core.plan_event."movement_id" IS '对应实际变动';
COMMENT ON COLUMN core.plan_event."reason" IS '办理依据';
COMMENT ON COLUMN core.plan_event."lineage_id" IS '转换证据组';

CREATE TABLE core.exit_plan (
    "id" VARCHAR PRIMARY KEY,
    "assignment_id" VARCHAR NOT NULL REFERENCES core.assignment(id),
    "estimated_on" DATE,
    "confirmed_on" DATE,
    "state" VARCHAR NOT NULL,
    "basis" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.exit_plan IS '一段任职的一次退出安排';
COMMENT ON COLUMN core.exit_plan."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.exit_plan."assignment_id" IS '拟退出任职';
COMMENT ON COLUMN core.exit_plan."estimated_on" IS '预计日期';
COMMENT ON COLUMN core.exit_plan."confirmed_on" IS '核准退出日';
COMMENT ON COLUMN core.exit_plan."state" IS '状态';
COMMENT ON COLUMN core.exit_plan."basis" IS '来源或政策版本';
COMMENT ON COLUMN core.exit_plan."lineage_id" IS '转换证据组';

CREATE TABLE core.handover (
    "id" VARCHAR PRIMARY KEY,
    "exit_id" VARCHAR NOT NULL REFERENCES core.exit_plan(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "training_days" INTEGER,
    "overlap_days" INTEGER,
    "handover_days" INTEGER,
    "backup_status" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("exit_id", "duty_id"),
    CHECK (overlap_days IS NULL OR (overlap_days<=training_days AND overlap_days<=handover_days AND training_days IS NOT NULL AND handover_days IS NOT NULL)),
    CHECK ("training_days" >= 0),
    CHECK ("overlap_days" >= 0),
    CHECK ("handover_days" >= 0)
);
COMMENT ON TABLE core.handover IS '一个退出事项涉及的一项职责';
COMMENT ON COLUMN core.handover."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.handover."exit_id" IS '退出安排';
COMMENT ON COLUMN core.handover."duty_id" IS '职责';
COMMENT ON COLUMN core.handover."training_days" IS '培养自然日';
COMMENT ON COLUMN core.handover."overlap_days" IS '核准并行天数';
COMMENT ON COLUMN core.handover."handover_days" IS '交接自然日';
COMMENT ON COLUMN core.handover."backup_status" IS '未核无人或已指定';
COMMENT ON COLUMN core.handover."lineage_id" IS '转换证据组';

CREATE TABLE core.successor (
    "id" VARCHAR PRIMARY KEY,
    "handover_id" VARCHAR NOT NULL REFERENCES core.handover(id),
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "ready_on" DATE,
    "state" VARCHAR NOT NULL,
    "test_id" VARCHAR REFERENCES core.qualification_test(id),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("handover_id", "person_id", "from_on"),
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.successor IS '一名接任候选的一段准备状态';
COMMENT ON COLUMN core.successor."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.successor."handover_id" IS '交接事项';
COMMENT ON COLUMN core.successor."person_id" IS '候选人';
COMMENT ON COLUMN core.successor."ready_on" IS '预计就绪日';
COMMENT ON COLUMN core.successor."state" IS '准备阶段';
COMMENT ON COLUMN core.successor."test_id" IS '实操证据';
COMMENT ON COLUMN core.successor."from_on" IS '起日';
COMMENT ON COLUMN core.successor."until_on" IS '止界';
COMMENT ON COLUMN core.successor."lineage_id" IS '转换证据组';

CREATE TABLE core.priority_area (
    "id" VARCHAR PRIMARY KEY,
    "name" VARCHAR NOT NULL,
    "target_ref" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.priority_area IS '一个核准业务方向';
COMMENT ON COLUMN core.priority_area."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.priority_area."name" IS '方向名称';
COMMENT ON COLUMN core.priority_area."target_ref" IS '批准目标';
COMMENT ON COLUMN core.priority_area."from_on" IS '起日';
COMMENT ON COLUMN core.priority_area."until_on" IS '止界';
COMMENT ON COLUMN core.priority_area."lineage_id" IS '转换证据组';

CREATE TABLE core.task_priority (
    "id" VARCHAR PRIMARY KEY,
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "area_id" VARCHAR NOT NULL REFERENCES core.priority_area(id),
    "weight" DECIMAL(12,9) NOT NULL,
    "target_hours" DECIMAL(20,6),
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("task_id", "area_id", "from_on"),
    CHECK (from_on < until_on),
    CHECK ("weight" BETWEEN 0 AND 1),
    CHECK ("target_hours" >= 0)
);
COMMENT ON TABLE core.task_priority IS '一项任务对某业务方向的分摊';
COMMENT ON COLUMN core.task_priority."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.task_priority."task_id" IS '任务';
COMMENT ON COLUMN core.task_priority."area_id" IS '战略方向';
COMMENT ON COLUMN core.task_priority."weight" IS '分摊权重';
COMMENT ON COLUMN core.task_priority."target_hours" IS '本期目标工时';
COMMENT ON COLUMN core.task_priority."from_on" IS '起日';
COMMENT ON COLUMN core.task_priority."until_on" IS '止界';
COMMENT ON COLUMN core.task_priority."lineage_id" IS '转换证据组';

CREATE TABLE core.task_effort (
    "id" VARCHAR PRIMARY KEY,
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "month_on" DATE NOT NULL,
    "hours" DECIMAL(20,6) NOT NULL,
    "effort_id" VARCHAR REFERENCES core.project_effort(id),
    "lineage_id" VARCHAR NOT NULL,
    CHECK (day(month_on) = 1),
    CHECK ("hours" >= 0)
);
COMMENT ON TABLE core.task_effort IS '一次人月工时分到具体任务的片段';
COMMENT ON COLUMN core.task_effort."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.task_effort."task_id" IS '任务';
COMMENT ON COLUMN core.task_effort."person_id" IS '人员';
COMMENT ON COLUMN core.task_effort."month_on" IS '月首';
COMMENT ON COLUMN core.task_effort."hours" IS '归属小时';
COMMENT ON COLUMN core.task_effort."effort_id" IS '对应项目投入片段';
COMMENT ON COLUMN core.task_effort."lineage_id" IS '转换证据组';

CREATE TABLE core.demand (
    "id" VARCHAR PRIMARY KEY,
    "task_id" VARCHAR NOT NULL REFERENCES core.task(id),
    "duty_id" VARCHAR NOT NULL REFERENCES core.duty(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "job_id" VARCHAR REFERENCES core.job(id),
    "from_at" TIMESTAMPTZ NOT NULL,
    "until_at" TIMESTAMPTZ NOT NULL,
    "min_primary" INTEGER NOT NULL,
    "min_backup" INTEGER NOT NULL,
    "independent" BOOLEAN NOT NULL,
    "deadline" TIMESTAMPTZ,
    "impact" VARCHAR NOT NULL,
    "approval" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (min_primary+min_backup>0),
    CHECK (from_at < until_at),
    CHECK ("min_primary" >= 0),
    CHECK ("min_backup" >= 0)
);
COMMENT ON TABLE core.demand IS '一项任务一项职责一个保障区间';
COMMENT ON COLUMN core.demand."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.demand."task_id" IS '任务';
COMMENT ON COLUMN core.demand."duty_id" IS '职责';
COMMENT ON COLUMN core.demand."org_id" IS '需求组织';
COMMENT ON COLUMN core.demand."job_id" IS '要求岗位';
COMMENT ON COLUMN core.demand."from_at" IS '需要开始';
COMMENT ON COLUMN core.demand."until_at" IS '需要结束';
COMMENT ON COLUMN core.demand."min_primary" IS '主岗人数';
COMMENT ON COLUMN core.demand."min_backup" IS '备岗人数';
COMMENT ON COLUMN core.demand."independent" IS '独立操作要求';
COMMENT ON COLUMN core.demand."deadline" IS '最晚到岗';
COMMENT ON COLUMN core.demand."impact" IS '缺失影响';
COMMENT ON COLUMN core.demand."approval" IS '核准依据';
COMMENT ON COLUMN core.demand."lineage_id" IS '转换证据组';

CREATE TABLE core.demand_requirement (
    "id" VARCHAR PRIMARY KEY,
    "demand_id" VARCHAR NOT NULL REFERENCES core.demand(id),
    "requirement_id" VARCHAR NOT NULL REFERENCES core.requirement(id),
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("demand_id", "requirement_id")
);
COMMENT ON TABLE core.demand_requirement IS '一项需求引用的一项生效要求';
COMMENT ON COLUMN core.demand_requirement."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.demand_requirement."demand_id" IS '任务要求';
COMMENT ON COLUMN core.demand_requirement."requirement_id" IS '岗位能力标准';
COMMENT ON COLUMN core.demand_requirement."lineage_id" IS '转换证据组';

CREATE TABLE core.demand_shift (
    "id" VARCHAR PRIMARY KEY,
    "demand_id" VARCHAR NOT NULL REFERENCES core.demand(id),
    "shift_id" VARCHAR NOT NULL REFERENCES core.shift(id),
    "kind" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("demand_id", "shift_id"),
    CHECK (kind IN ('PRIMARY','BACKUP'))
);
COMMENT ON TABLE core.demand_shift IS '一次需求与一个已安排班次的关联';
COMMENT ON COLUMN core.demand_shift."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.demand_shift."demand_id" IS '需求';
COMMENT ON COLUMN core.demand_shift."shift_id" IS '排班';
COMMENT ON COLUMN core.demand_shift."kind" IS '主或备';
COMMENT ON COLUMN core.demand_shift."lineage_id" IS '转换证据组';

CREATE TABLE core.service_period (
    "id" VARCHAR PRIMARY KEY,
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "service_code" VARCHAR NOT NULL,
    "complexity" VARCHAR NOT NULL,
    "scheme" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "received" INTEGER,
    "completed" INTEGER,
    "qualified" INTEGER,
    "backlog" INTEGER,
    "rework" INTEGER,
    "on_time" INTEGER,
    "outsourced" INTEGER,
    "hours" DECIMAL(20,6),
    "waiting_hours" DECIMAL(20,6),
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("org_id", "service_code", "complexity", "scheme", "from_on"),
    CHECK (from_on < until_on),
    CHECK ("received" >= 0),
    CHECK ("completed" >= 0),
    CHECK ("qualified" >= 0),
    CHECK ("backlog" >= 0),
    CHECK ("rework" >= 0),
    CHECK ("on_time" >= 0),
    CHECK ("outsourced" >= 0),
    CHECK ("hours" >= 0),
    CHECK ("waiting_hours" >= 0)
);
COMMENT ON TABLE core.service_period IS '组织在可比口径下的一类服务期间';
COMMENT ON COLUMN core.service_period."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.service_period."org_id" IS '组织';
COMMENT ON COLUMN core.service_period."service_code" IS '服务类别';
COMMENT ON COLUMN core.service_period."complexity" IS '难度层';
COMMENT ON COLUMN core.service_period."scheme" IS '标准版';
COMMENT ON COLUMN core.service_period."from_on" IS '起日';
COMMENT ON COLUMN core.service_period."until_on" IS '止界';
COMMENT ON COLUMN core.service_period."received" IS '受理量';
COMMENT ON COLUMN core.service_period."completed" IS '完成量';
COMMENT ON COLUMN core.service_period."qualified" IS '合格量';
COMMENT ON COLUMN core.service_period."backlog" IS '积压量';
COMMENT ON COLUMN core.service_period."rework" IS '返工量';
COMMENT ON COLUMN core.service_period."on_time" IS '按时量';
COMMENT ON COLUMN core.service_period."outsourced" IS '外包量';
COMMENT ON COLUMN core.service_period."hours" IS '归属工时';
COMMENT ON COLUMN core.service_period."waiting_hours" IS '等待小时';
COMMENT ON COLUMN core.service_period."lineage_id" IS '转换证据组';

CREATE TABLE core.policy (
    "id" VARCHAR PRIMARY KEY,
    "policy_code" VARCHAR NOT NULL,
    "revision" VARCHAR NOT NULL,
    "scope" VARCHAR NOT NULL,
    "standard_hours" DECIMAL(20,6),
    "period_unit" VARCHAR,
    "rest_rule" VARCHAR,
    "conflict_rule" VARCHAR,
    "approval" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    UNIQUE ("policy_code", "revision", "scope"),
    CHECK (from_on < until_on),
    CHECK ("standard_hours" >= 0)
);
COMMENT ON TABLE core.policy IS '制度一次生效版本';
COMMENT ON COLUMN core.policy."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.policy."policy_code" IS '制度';
COMMENT ON COLUMN core.policy."revision" IS '版号';
COMMENT ON COLUMN core.policy."scope" IS '适用范围';
COMMENT ON COLUMN core.policy."standard_hours" IS '周期标准小时';
COMMENT ON COLUMN core.policy."period_unit" IS '周期单位';
COMMENT ON COLUMN core.policy."rest_rule" IS '休息条款';
COMMENT ON COLUMN core.policy."conflict_rule" IS '职责隔离规则';
COMMENT ON COLUMN core.policy."approval" IS '核准依据';
COMMENT ON COLUMN core.policy."from_on" IS '起日';
COMMENT ON COLUMN core.policy."until_on" IS '止界';
COMMENT ON COLUMN core.policy."lineage_id" IS '转换证据组';

CREATE TABLE core.policy_scope (
    "id" VARCHAR PRIMARY KEY,
    "assignment_id" VARCHAR NOT NULL REFERENCES core.assignment(id),
    "policy_id" VARCHAR NOT NULL REFERENCES core.policy(id),
    "exception_ref" VARCHAR,
    "from_on" DATE NOT NULL,
    "until_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.policy_scope IS '任职适用的制度与批准例外';
COMMENT ON COLUMN core.policy_scope."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.policy_scope."assignment_id" IS '任职';
COMMENT ON COLUMN core.policy_scope."policy_id" IS '制度';
COMMENT ON COLUMN core.policy_scope."exception_ref" IS '例外批文';
COMMENT ON COLUMN core.policy_scope."from_on" IS '起日';
COMMENT ON COLUMN core.policy_scope."until_on" IS '止界';
COMMENT ON COLUMN core.policy_scope."lineage_id" IS '转换证据组';

CREATE TABLE core.management_case (
    "id" VARCHAR PRIMARY KEY,
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "question_code" VARCHAR NOT NULL,
    "opened_on" DATE NOT NULL,
    "owner_ref" VARCHAR NOT NULL,
    "baseline_release" VARCHAR NOT NULL,
    "original_ref" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.management_case IS '一次需跟踪的管理事项';
COMMENT ON COLUMN core.management_case."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.management_case."org_id" IS '发起或责任组织';
COMMENT ON COLUMN core.management_case."question_code" IS '问题编号';
COMMENT ON COLUMN core.management_case."opened_on" IS '首次提出日';
COMMENT ON COLUMN core.management_case."owner_ref" IS '责任方';
COMMENT ON COLUMN core.management_case."baseline_release" IS '原批次';
COMMENT ON COLUMN core.management_case."original_ref" IS '原判断引用';
COMMENT ON COLUMN core.management_case."lineage_id" IS '转换证据组';

CREATE TABLE core.option_plan (
    "id" VARCHAR PRIMARY KEY,
    "case_id" VARCHAR NOT NULL REFERENCES core.management_case(id),
    "kind" VARCHAR NOT NULL,
    "source_org" VARCHAR REFERENCES core.org(id),
    "ready_on" DATE,
    "days_needed" INTEGER,
    "impact" VARCHAR NOT NULL,
    "assumption" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK ("days_needed" >= 0)
);
COMMENT ON TABLE core.option_plan IS '一项管理事项的一个备选方案';
COMMENT ON COLUMN core.option_plan."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.option_plan."case_id" IS '事项';
COMMENT ON COLUMN core.option_plan."kind" IS '调配培养招聘外包或其他';
COMMENT ON COLUMN core.option_plan."source_org" IS '资源来源';
COMMENT ON COLUMN core.option_plan."ready_on" IS '最早到位日';
COMMENT ON COLUMN core.option_plan."days_needed" IS '准备天数';
COMMENT ON COLUMN core.option_plan."impact" IS '调出方影响';
COMMENT ON COLUMN core.option_plan."assumption" IS '适用前提';
COMMENT ON COLUMN core.option_plan."lineage_id" IS '转换证据组';

CREATE TABLE core.option_cost (
    "id" VARCHAR PRIMARY KEY,
    "option_id" VARCHAR NOT NULL REFERENCES core.option_plan(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "kind" VARCHAR NOT NULL,
    "amount" DECIMAL(28,8) NOT NULL,
    "currency" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "basis" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.option_cost IS '一项方案在一段可比期间的一项成本';
COMMENT ON COLUMN core.option_cost."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.option_cost."option_id" IS '方案';
COMMENT ON COLUMN core.option_cost."org_id" IS '承担方';
COMMENT ON COLUMN core.option_cost."kind" IS '成本类别';
COMMENT ON COLUMN core.option_cost."amount" IS '增量费用';
COMMENT ON COLUMN core.option_cost."currency" IS '币种';
COMMENT ON COLUMN core.option_cost."from_on" IS '起日';
COMMENT ON COLUMN core.option_cost."until_on" IS '止界';
COMMENT ON COLUMN core.option_cost."basis" IS '测算依据';
COMMENT ON COLUMN core.option_cost."lineage_id" IS '转换证据组';

CREATE TABLE core.budget_period (
    "id" VARCHAR PRIMARY KEY,
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "category" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "approved" DECIMAL(28,8) NOT NULL,
    "actual" DECIMAL(28,8),
    "currency" VARCHAR NOT NULL,
    "revision" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.budget_period IS '组织一项获批预算及执行口径';
COMMENT ON COLUMN core.budget_period."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.budget_period."org_id" IS '组织';
COMMENT ON COLUMN core.budget_period."category" IS '费用类别';
COMMENT ON COLUMN core.budget_period."from_on" IS '起日';
COMMENT ON COLUMN core.budget_period."until_on" IS '止界';
COMMENT ON COLUMN core.budget_period."approved" IS '批准预算';
COMMENT ON COLUMN core.budget_period."actual" IS '实际值';
COMMENT ON COLUMN core.budget_period."currency" IS '币种';
COMMENT ON COLUMN core.budget_period."revision" IS '版本';
COMMENT ON COLUMN core.budget_period."lineage_id" IS '转换证据组';

CREATE TABLE core.decision (
    "id" VARCHAR PRIMARY KEY,
    "case_id" VARCHAR NOT NULL REFERENCES core.management_case(id),
    "option_id" VARCHAR REFERENCES core.option_plan(id),
    "decided_on" DATE NOT NULL,
    "owner_ref" VARCHAR NOT NULL,
    "due_on" DATE NOT NULL,
    "approval" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.decision IS '一个事项的一次正式决定';
COMMENT ON COLUMN core.decision."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.decision."case_id" IS '事项';
COMMENT ON COLUMN core.decision."option_id" IS '选中方案';
COMMENT ON COLUMN core.decision."decided_on" IS '决定日';
COMMENT ON COLUMN core.decision."owner_ref" IS '承办方';
COMMENT ON COLUMN core.decision."due_on" IS '期限';
COMMENT ON COLUMN core.decision."approval" IS '确认依据';
COMMENT ON COLUMN core.decision."lineage_id" IS '转换证据组';

CREATE TABLE core.goal (
    "id" VARCHAR PRIMARY KEY,
    "decision_id" VARCHAR NOT NULL REFERENCES core.decision(id),
    "org_id" VARCHAR NOT NULL REFERENCES core.org(id),
    "metric_key" VARCHAR NOT NULL,
    "side" VARCHAR NOT NULL,
    "unit" VARCHAR NOT NULL,
    "baseline" DECIMAL(28,8),
    "target" DECIMAL(28,8),
    "criterion" VARCHAR NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "review_on" DATE NOT NULL,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.goal IS '决定下一个受影响方的一项验收目标';
COMMENT ON COLUMN core.goal."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.goal."decision_id" IS '决定';
COMMENT ON COLUMN core.goal."org_id" IS '受影响方';
COMMENT ON COLUMN core.goal."metric_key" IS '指标及口径版';
COMMENT ON COLUMN core.goal."side" IS '调入调出或其他';
COMMENT ON COLUMN core.goal."unit" IS '单位';
COMMENT ON COLUMN core.goal."baseline" IS '基准值';
COMMENT ON COLUMN core.goal."target" IS '目标值';
COMMENT ON COLUMN core.goal."criterion" IS '验收条件';
COMMENT ON COLUMN core.goal."from_on" IS '基准起日';
COMMENT ON COLUMN core.goal."until_on" IS '基准止界';
COMMENT ON COLUMN core.goal."review_on" IS '应复查日';
COMMENT ON COLUMN core.goal."lineage_id" IS '转换证据组';

CREATE TABLE core.action_event (
    "id" VARCHAR PRIMARY KEY,
    "decision_id" VARCHAR NOT NULL REFERENCES core.decision(id),
    "happened_at" TIMESTAMPTZ NOT NULL,
    "owner_ref" VARCHAR NOT NULL,
    "prior_state" VARCHAR,
    "state" VARCHAR NOT NULL,
    "action_kind" VARCHAR NOT NULL,
    "target_table" VARCHAR,
    "target_id" VARCHAR,
    "evidence_ref" VARCHAR NOT NULL,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.action_event IS '一次执行或状态变化';
COMMENT ON COLUMN core.action_event."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.action_event."decision_id" IS '决定';
COMMENT ON COLUMN core.action_event."happened_at" IS '执行时刻';
COMMENT ON COLUMN core.action_event."owner_ref" IS '执行方';
COMMENT ON COLUMN core.action_event."prior_state" IS '前状态';
COMMENT ON COLUMN core.action_event."state" IS '新状态';
COMMENT ON COLUMN core.action_event."action_kind" IS '动作';
COMMENT ON COLUMN core.action_event."target_table" IS '业务对象表';
COMMENT ON COLUMN core.action_event."target_id" IS '业务对象号';
COMMENT ON COLUMN core.action_event."evidence_ref" IS '凭据';
COMMENT ON COLUMN core.action_event."lineage_id" IS '转换证据组';

CREATE TABLE core.follow_up (
    "id" VARCHAR PRIMARY KEY,
    "goal_id" VARCHAR NOT NULL REFERENCES core.goal(id),
    "checked_on" DATE NOT NULL,
    "from_on" DATE NOT NULL,
    "until_on" DATE NOT NULL,
    "observed" DECIMAL(28,8),
    "comparable" BOOLEAN NOT NULL,
    "side_effect" VARCHAR,
    "verdict" VARCHAR NOT NULL,
    "reviewer" VARCHAR NOT NULL,
    "evidence_ref" VARCHAR NOT NULL,
    "next_on" DATE,
    "lineage_id" VARCHAR NOT NULL,
    CHECK (from_on < until_on)
);
COMMENT ON TABLE core.follow_up IS '每一目标的一次复测';
COMMENT ON COLUMN core.follow_up."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.follow_up."goal_id" IS '目标';
COMMENT ON COLUMN core.follow_up."checked_on" IS '复查日';
COMMENT ON COLUMN core.follow_up."from_on" IS '复测起日';
COMMENT ON COLUMN core.follow_up."until_on" IS '复测止界';
COMMENT ON COLUMN core.follow_up."observed" IS '实测值';
COMMENT ON COLUMN core.follow_up."comparable" IS '是否可比';
COMMENT ON COLUMN core.follow_up."side_effect" IS '副作用';
COMMENT ON COLUMN core.follow_up."verdict" IS '复核结果';
COMMENT ON COLUMN core.follow_up."reviewer" IS '复核人';
COMMENT ON COLUMN core.follow_up."evidence_ref" IS '证据';
COMMENT ON COLUMN core.follow_up."next_on" IS '下次复查';
COMMENT ON COLUMN core.follow_up."lineage_id" IS '转换证据组';

CREATE TABLE core.development_intent (
    "id" VARCHAR PRIMARY KEY,
    "person_id" VARCHAR NOT NULL REFERENCES core.person(id),
    "plan_id" VARCHAR REFERENCES core.development_plan(id),
    "registered_on" DATE NOT NULL,
    "kind" VARCHAR NOT NULL,
    "state" VARCHAR NOT NULL,
    "eligible" BOOLEAN,
    "evidence_ref" VARCHAR,
    "lineage_id" VARCHAR NOT NULL
);
COMMENT ON TABLE core.development_intent IS '一次正式登记的发展申请或意向';
COMMENT ON COLUMN core.development_intent."id" IS '本表稳定记录号';
COMMENT ON COLUMN core.development_intent."person_id" IS '人员';
COMMENT ON COLUMN core.development_intent."plan_id" IS '相关计划';
COMMENT ON COLUMN core.development_intent."registered_on" IS '登记日';
COMMENT ON COLUMN core.development_intent."kind" IS '方向或带教意愿';
COMMENT ON COLUMN core.development_intent."state" IS '状态';
COMMENT ON COLUMN core.development_intent."eligible" IS '资格核准';
COMMENT ON COLUMN core.development_intent."evidence_ref" IS '受限依据';
COMMENT ON COLUMN core.development_intent."lineage_id" IS '转换证据组';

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
    UNIQUE ("definition_id", "scope_key", "subject_id", "from_on", "until_on"),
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
    UNIQUE ("issue_key", "audience", "subject_type", "subject_id", "from_on", "until_on"),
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

-- 基准日视图。所有期间含起不含止。发布须先清除受影响范围的 foundation_issues。
CREATE VIEW mart.active_assignment AS
SELECT a.id AS assignment_id,e.person_id,a.employment_id,a.org_id,a.job_id,
       a.post_id,a.kind,a.share,a.secondment_id,r.basis
FROM core.assignment a
JOIN core.employment e ON e.id=a.employment_id
CROSS JOIN ingest.release r
LEFT JOIN core.post p ON p.id=a.post_id
LEFT JOIN core.secondment s ON s.id=a.secondment_id
WHERE e.from_on<=r.basis AND (e.until_on IS NULL OR r.basis<e.until_on)
  AND a.from_on<=r.basis AND (a.until_on IS NULL OR r.basis<a.until_on)
  AND (a.post_id IS NULL OR (p.from_on<=r.basis AND (p.until_on IS NULL OR r.basis<p.until_on)))
  AND (a.secondment_id IS NULL OR (s.state='APPROVED' AND s.from_on<=r.basis
       AND (s.until_on IS NULL OR r.basis<s.until_on)));

CREATE VIEW mart.roster AS
WITH employed AS (
    SELECT e.person_id,e.id AS employment_id,r.basis
    FROM core.employment e CROSS JOIN ingest.release r
    WHERE e.from_on<=r.basis AND (e.until_on IS NULL OR r.basis<e.until_on)
), admin AS (
    SELECT e.person_id,e.basis,count(f.id) AS admin_count,
           CASE WHEN count(f.id)=1 THEN min(f.org_id) END AS admin_org_id
    FROM employed e LEFT JOIN core.admin_affiliation f ON f.employment_id=e.employment_id
      AND f.from_on<=e.basis AND (f.until_on IS NULL OR e.basis<f.until_on)
    GROUP BY e.person_id,e.basis
), jobs AS (
    SELECT person_id,count(*) AS primary_count,min(org_id) AS org_id,
           min(job_id) AS job_id,min(post_id) AS post_id
    FROM mart.active_assignment
    WHERE kind='PRIMARY' AND secondment_id IS NULL GROUP BY person_id
)
SELECT a.person_id,a.basis,coalesce(j.primary_count,0) AS primary_count,
       CASE WHEN j.primary_count=1 THEN j.org_id END AS org_id,
       CASE WHEN j.primary_count=1 THEN j.post_id END AS post_id,
       CASE WHEN j.primary_count=1 THEN j.job_id END AS job_id,
       a.admin_count,a.admin_org_id
FROM admin a LEFT JOIN jobs j USING(person_id);

CREATE VIEW mart.post_occupancy AS
SELECT p.id AS post_id,p.org_id,p.job_id,r.basis,
       count(DISTINCT a.person_id) FILTER (WHERE a.kind='PRIMARY') AS primary_people,
       count(DISTINCT a.person_id) FILTER (WHERE a.kind='SECONDARY') AS other_people,
       count(DISTINCT a.person_id) FILTER (WHERE a.secondment_id IS NOT NULL) AS seconded_people,
       count(DISTINCT a.person_id) AS total_people
FROM core.post p CROSS JOIN ingest.release r
LEFT JOIN mart.active_assignment a ON a.post_id=p.id
WHERE p.from_on<=r.basis AND (p.until_on IS NULL OR r.basis<p.until_on)
GROUP BY p.id,p.org_id,p.job_id,r.basis;

CREATE VIEW mart.active_line AS
SELECT x.id AS link_id,x.line_id,l.line_code,l.name,r.basis,
       CASE WHEN x.job_id IS NOT NULL THEN 'JOB' WHEN x.org_id IS NOT NULL THEN 'ORG'
            WHEN x.person_id IS NOT NULL THEN 'PERSON' ELSE 'TASK' END AS target_kind,
       coalesce(x.job_id,x.org_id,x.person_id,x.task_id) AS target_id
FROM core.line_link x JOIN core.business_line l ON l.id=x.line_id CROSS JOIN ingest.release r
WHERE x.from_on<=r.basis AND (x.until_on IS NULL OR r.basis<x.until_on);

-- 按单项职责选最具体的生效层。先识别同层冲突与排除，禁止回退到已被覆盖的下层。
CREATE VIEW mart.assignment_duty AS
WITH rules AS (
    SELECT a.assignment_id,d.id AS rule_id,d.duty_id,d.critical,d.basis AS evidence,
           'JOB' AS duty_source,1 AS priority,'APPLY' AS effect
    FROM mart.active_assignment a JOIN core.job_duty d ON d.job_id=a.job_id
    WHERE d.from_on<=a.basis AND (d.until_on IS NULL OR a.basis<d.until_on)
    UNION ALL
    SELECT a.assignment_id,d.id,d.duty_id,d.critical,d.basis,'ORG_JOB',2,d.effect
    FROM mart.active_assignment a JOIN core.org_job_duty d ON d.org_id=a.org_id AND d.job_id=a.job_id
    WHERE d.from_on<=a.basis AND (d.until_on IS NULL OR a.basis<d.until_on)
    UNION ALL
    SELECT a.assignment_id,d.id,d.duty_id,d.critical,d.basis,'POST',3,d.effect
    FROM mart.active_assignment a JOIN core.post_duty d ON d.post_id=a.post_id
    WHERE d.from_on<=a.basis AND (d.until_on IS NULL OR a.basis<d.until_on)
), ranked AS (
    SELECT *,max(priority) OVER (PARTITION BY assignment_id,duty_id) AS highest,
           count(*) OVER (PARTITION BY assignment_id,duty_id,priority) AS matches
    FROM rules
)
SELECT assignment_id,duty_id,critical,duty_source,rule_id,evidence
FROM ranked WHERE priority=highest AND matches=1 AND effect='APPLY';

-- 全历史区间核查。每行指向一组冲突，不修改或删除源记录。
CREATE VIEW mart.foundation_issues AS
SELECT 'ADMIN_EMPLOYMENT_PERIOD' AS rule_code,a.id AS record_id,b.id AS related_id
FROM core.admin_affiliation a JOIN core.employment b ON b.id=a.employment_id
WHERE a.from_on<b.from_on OR coalesce(a.until_on,DATE 'infinity')>coalesce(b.until_on,DATE 'infinity')
UNION ALL
SELECT 'JOB_EMPLOYMENT_PERIOD' AS rule_code,a.id AS record_id,b.id AS related_id
FROM core.assignment a JOIN core.employment b ON b.id=a.employment_id
WHERE a.from_on<b.from_on OR coalesce(a.until_on,DATE 'infinity')>coalesce(b.until_on,DATE 'infinity')
UNION ALL
SELECT 'JOB_POST_PERIOD' AS rule_code,a.id AS record_id,b.id AS related_id
FROM core.assignment a JOIN core.post b ON b.id=a.post_id
WHERE a.from_on<b.from_on OR coalesce(a.until_on,DATE 'infinity')>coalesce(b.until_on,DATE 'infinity')
UNION ALL
SELECT 'JOB_LOAN_PERIOD' AS rule_code,a.id AS record_id,b.id AS related_id
FROM core.assignment a JOIN core.secondment b ON b.id=a.secondment_id
WHERE a.from_on<b.from_on OR coalesce(a.until_on,DATE 'infinity')>coalesce(b.until_on,DATE 'infinity')
UNION ALL
SELECT 'LOAN_EMPLOYMENT_PERIOD' AS rule_code,a.id AS record_id,b.id AS related_id
FROM core.secondment a JOIN core.employment b ON b.id=a.employment_id
WHERE a.from_on<b.from_on OR coalesce(a.until_on,DATE 'infinity')>coalesce(b.until_on,DATE 'infinity')
UNION ALL
SELECT 'POST_DUTY_PERIOD' AS rule_code,a.id AS record_id,b.id AS related_id
FROM core.post_duty a JOIN core.post b ON b.id=a.post_id
WHERE a.from_on<b.from_on OR coalesce(a.until_on,DATE 'infinity')>coalesce(b.until_on,DATE 'infinity')
UNION ALL
SELECT 'ADMIN_OVERLAP',a.id,b.id
FROM core.admin_affiliation a JOIN core.admin_affiliation b ON a.id<b.id
JOIN core.employment ea ON ea.id=a.employment_id
JOIN core.employment eb ON eb.id=b.employment_id AND eb.person_id=ea.person_id
WHERE a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity')
UNION ALL
SELECT 'PRIMARY_OVERLAP',a.id,b.id
FROM core.assignment a JOIN core.assignment b ON a.id<b.id
JOIN core.employment ea ON ea.id=a.employment_id
JOIN core.employment eb ON eb.id=b.employment_id AND eb.person_id=ea.person_id
WHERE a.kind='PRIMARY' AND b.kind='PRIMARY' AND a.secondment_id IS NULL AND b.secondment_id IS NULL
  AND a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity')
UNION ALL
SELECT 'LOAN_PRIMARY_OVERLAP',a.id,b.id
FROM core.assignment a JOIN core.assignment b ON a.id<b.id
JOIN core.employment ea ON ea.id=a.employment_id
JOIN core.employment eb ON eb.id=b.employment_id AND eb.person_id=ea.person_id
WHERE a.kind='PRIMARY' AND b.kind='PRIMARY' AND a.secondment_id=b.secondment_id
  AND a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity')
UNION ALL
SELECT 'ROLE_OVERLAP',a.id,b.id
FROM core.assignment a JOIN core.assignment b ON a.id<b.id
JOIN core.employment ea ON ea.id=a.employment_id
JOIN core.employment eb ON eb.id=b.employment_id AND eb.person_id=ea.person_id
WHERE a.org_id=b.org_id AND a.job_id=b.job_id AND a.kind=b.kind AND a.post_id IS NOT DISTINCT FROM b.post_id AND a.secondment_id IS NOT DISTINCT FROM b.secondment_id
  AND a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity')
UNION ALL
SELECT 'JOB_DUTY_OVERLAP',a.id,b.id
FROM core.job_duty a JOIN core.job_duty b ON a.id<b.id
WHERE a.job_id=b.job_id AND a.duty_id=b.duty_id
  AND a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity')
UNION ALL
SELECT 'ORG_DUTY_OVERLAP',a.id,b.id
FROM core.org_job_duty a JOIN core.org_job_duty b ON a.id<b.id
WHERE a.org_id=b.org_id AND a.job_id=b.job_id AND a.duty_id=b.duty_id
  AND a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity')
UNION ALL
SELECT 'POST_DUTY_OVERLAP',a.id,b.id
FROM core.post_duty a JOIN core.post_duty b ON a.id<b.id
WHERE a.post_id=b.post_id AND a.duty_id=b.duty_id
  AND a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity')
UNION ALL
SELECT 'LINE_OVERLAP',a.id,b.id
FROM core.line_link a JOIN core.line_link b ON a.id<b.id
WHERE a.line_id=b.line_id AND a.job_id IS NOT DISTINCT FROM b.job_id AND a.org_id IS NOT DISTINCT FROM b.org_id AND a.task_id IS NOT DISTINCT FROM b.task_id AND a.person_id IS NOT DISTINCT FROM b.person_id
  AND a.from_on<coalesce(b.until_on,DATE 'infinity') AND b.from_on<coalesce(a.until_on,DATE 'infinity');

CREATE VIEW mart.work_by_month AS
SELECT w.id AS work_id,w.person_id,w.month_on,w.scheme,w.workdays,w.hours,w.standard_hours,
       w.hours/nullif(w.workdays,0) AS daily_hours,
       w.hours/nullif(w.standard_hours,0) AS utilization
FROM core.work_month w CROSS JOIN ingest.release r
WHERE w.closed AND w.month_on<date_trunc('month',r.basis);

CREATE VIEW mart.project_by_month AS
SELECT person_id,month_on,count(DISTINCT project_id) AS projects,
       count(DISTINCT role_code) AS roles,sum(hours) AS project_hours
FROM core.project_effort GROUP BY person_id,month_on;

CREATE VIEW mart.review_history AS
SELECT person_id,review_year,scheme,eligible,grade,score,state,confirmed_on
FROM core.review;

CREATE VIEW mart.practice_window AS
SELECT s.id AS training_skill_id,t.person_id,s.skill_id,t.learned_on,
       t.learned_on+90 AS closes_on,r.basis,
       min(p.practiced_on) FILTER (
           WHERE l.confirmed AND p.person_id=t.person_id AND p.skill_id=s.skill_id
             AND p.practiced_on BETWEEN t.learned_on+1 AND least(t.learned_on+90,r.basis)
       ) AS first_confirmed_on
FROM core.training_skill s JOIN core.training t ON t.id=s.training_id
CROSS JOIN ingest.release r
LEFT JOIN core.practice_link l ON l.training_skill_id=s.id
LEFT JOIN core.practice p ON p.id=l.practice_id
WHERE t.learned_on<=r.basis
GROUP BY s.id,t.person_id,s.skill_id,t.learned_on,r.basis;

CREATE VIEW mart.handover_window AS
SELECT h.id AS handover_id,h.duty_id,e.assignment_id,e.estimated_on,e.confirmed_on,e.state,
       CASE WHEN e.state='CONFIRMED' AND e.confirmed_on IS NOT NULL
            THEN e.confirmed_on - h.training_days - h.handover_days + h.overlap_days END AS latest_start,
       h.backup_status
FROM core.handover h JOIN core.exit_plan e ON e.id=h.exit_id;

CREATE VIEW mart.demand_evidence AS
SELECT d.id AS demand_id,d.task_id,d.duty_id,d.from_at,d.until_at,d.min_primary,d.min_backup,
       x.kind AS coverage_role,s.id AS shift_id,s.person_id,s.state AS shift_state,
       (s.from_at<=d.from_at AND s.until_at>=d.until_at) AS spans_window,
       (s.duty_id=d.duty_id AND s.task_id=d.task_id) AS duty_task_match
FROM core.demand d LEFT JOIN core.demand_shift x ON x.demand_id=d.id
LEFT JOIN core.shift s ON s.id=x.shift_id;

CREATE VIEW mart.outcome_review AS
SELECT d.case_id,g.decision_id,g.id AS goal_id,g.org_id,g.side,g.metric_key,g.unit,
       g.baseline,g.target,g.criterion,g.review_on,f.id AS follow_up_id,
       f.checked_on,f.observed,f.comparable,f.side_effect,f.verdict,
       CASE WHEN f.comparable THEN f.observed-g.baseline END AS delta
FROM core.goal g JOIN core.decision d ON d.id=g.decision_id
LEFT JOIN core.follow_up f ON f.goal_id=g.id;
COMMIT;
