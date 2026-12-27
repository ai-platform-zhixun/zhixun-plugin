"""V1.3 field dictionary. Source columns are never inferred from sample values."""
import hashlib
from collections import defaultdict

# Pinned names and types include the ordinal position of every column.
STANDARD_SCHEMA = "54bc81486a4c039bd1d4c728443eae52c27795ddaa69412125b5794fe56e967d"
CORE_TOPICS = {
    '人员与组织': """person 人员身份
person_version 人员基本信息
employment 劳动关系
admin_affiliation 行政归属记录
org 组织身份
org_version 组织历史名称
org_relation 组织隶属关系
business_line 业务条线
line_link 条线关联
reporting 汇报关系
movement 人事异动
grade_history 职级履历
secondment 借调安排
experience 职业经历""",
    '岗位与职责': """job 岗位类别
job_version 岗位定义
post 岗位位置
assignment 任职记录
duty 职责
job_duty 岗位职责
post_duty 位置职责
org_duty 组织职责
org_job_duty 组织岗位职责
establishment 核定编制
vacancy 空岗记录
requirement 能力要求
authorization 职责授权
demand 人员需求
demand_requirement 需求条件
demand_shift 需求与班次
shift 班次安排""",
    '能力与发展': """education 教育经历
credential 资格证照
credential_period 资格状态
skill 技能目录
skill_review 技能评定
qualification_test 独立操作验证
development_intent 发展意愿
development_plan 培养与轮岗计划
training 培训记录
training_skill 培训技能
practice 技能实践
practice_link 培训实践关联
opportunity 实践机会核查
plan_event 计划执行记录
exit_plan 离岗计划
handover 交接安排
successor 接任候选""",
    '考核与奖惩': """review 年度考核记录
recognition 奖惩记录
assessment 测评分项""",
    '工时与假勤': """work_month 月度工时
attendance 出勤时段
absence 假勤占用
leave_balance 假期余额
trip 出差行程""",
    '任务与成果': """project 项目身份
project_version 项目版本
project_effort 项目月度投入
task 任务身份
task_version 任务版本
task_role 任务分工
task_effort 任务投入
task_priority 任务方向
priority_area 重点方向
deliverable 成果登记
contributor 成果参与人
acceptance 成果验收与采用
evidence 材料依据""",
    '管理与制度': """management_case 管理事项
goal 验收目标
decision 管理决定
action_event 行动记录
option_plan 备选方案
option_cost 方案成本
policy 制度版本
policy_scope 制度适用范围
code_value 业务枚举
follow_up 复测记录
service_period 服务期间
budget_period 预算周期""",
}
TABLE_LABELS = {'core.'+key:(label,topic) for topic,block in CORE_TOPICS.items()
                for key,label in (line.split() for line in block.splitlines())}
for key, label in zip('release batch row_ref source_detail identity_map code_map input_link quality_issue'.split(),
                      '数据版本 采集批次 来源行定位 来源片段 身份映射 代码映射 补充来源 质量例外'.split(),strict=True):
    TABLE_LABELS['ingest.'+key] = (label,'来源追溯')

ORG_COLUMNS = '组织标识 组织编号 上级组织标识 节点类型 来源原名 展示名称 组织类别 显示顺序 所属单位标识 行政深度 单位内部门深度 展示路径 来源路径 上级组织编号 所属单位简称 业务层级'
# View columns are positional only after the full schema contract has been verified.
VIEW_LABELS = {
    'mart.org_membership': ('在册人员行政归属','每名在册人员','按登记单位计一次。无部门编号仍计入单位，不能推断为直属。',
        '人员标识 统计基准日 登记单位标识 登记单位简称 行政部门标识 行政部门名称 行政组织类别 人员组织路径 部门归属待核'),
    'mart.org_headcount': ('标准组织人数','每个行政组织节点','比较单位用自身人数。下钻用含下级人数，不能把父子节点重复相加。',
        ORG_COLUMNS+' 自身人数 含下级人数 本单位部门待核人数 含下级部门待核人数 在册展示标记 业务部门候选标记'),
    'mart.org_directory': ('标准组织名录','每个基准日行政节点','按组织标识和上级标识建树。同名部门按编号区分，简称仅用于展示。',ORG_COLUMNS),
    'mart.work_by_month': ('月度工时指标','每人每月每种工时口径','先核对工时制度。日均按工时与工作日合计重算，不平均百分比。',
        '月工时记录标识 人员标识 核算月份 核算制度 工作日数 实际工时 标准工时 日均工时 标准工时利用率'),
    'mart.review_history': ('员工年度考核','每人每年每个考核方案','应考范围不明时不得填为未通过。仅按明确登记等级计算次数。',
        '人员标识 考核年度 考核方案 应考标记 年度考核等级 考核分数 考核状态 确认日期'),
    'mart.roster': ('基准日在册名册','每名在册人员','主岗组织和行政归属独立。对应数量为一时才使用组织编号。',
        '人员标识 统计基准日 主岗数量 主岗组织标识 主岗位置标识 主岗类别标识 行政归属数量 行政组织标识'),
    'mart.active_assignment': ('当前任职','每段有效任职','一人可能多岗，按人员标识去重后统计人数。',
        '任职标识 人员标识 劳动关系标识 任职组织标识 岗位类别标识 岗位位置标识 任职性质 投入份额 借调标识 统计基准日'),
    'mart.active_line': ('有效业务条线','每条当前有效的条线关联','业务条线可跨组织，不能代替行政层级。',
        '关联标识 条线标识 条线代码 条线名称 统计基准日 关联对象类型 关联对象标识'),
    'mart.admin_headcount': ('原名行政人数','每个主档组织节点','保留主档原名供核对，展示与标签优先使用标准组织人数。',
        '组织编号 组织原名 节点类型 原始组织路径 本单位或本部门人数 含下级人数 其中部门待核人数 所属单位原名'),
    'mart.assignment_duty': ('任职有效职责','每段任职的一项职责','核对职责来源、覆盖与排除条件，不能按职责行数统计人数。',
        '任职标识 职责标识 关键职责标记 职责来源 规则标识 职责依据'),
    'mart.demand_evidence': ('需求保障依据','每项需求的班次与人员证据','核对全时段覆盖、班次状态和职责匹配，不能按证据行数统计独立人员。',
        '需求标识 任务标识 职责标识 需求开始时刻 需求结束时刻 主岗最低人数 备岗最低人数 保障角色 班次标识 人员标识 班次状态 全程覆盖标记 职责任务匹配标记'),
    'mart.foundation_issues': ('关系质量检查','每项关系异常','零行仅表示未命中当前检查规则，不能代表所有数据已确认。',
        '异常规则编码 记录标识 关联记录标识'),
    'mart.handover_window': ('交接准备窗口','每项离岗交接安排','预计离岗日期不能替代已确认的日期，接任状态需另核。',
        '交接标识 职责标识 任职标识 预计离岗日期 确认离岗日期 交接状态 最晚启动日期 备岗状态'),
    'mart.outcome_review': ('管理措施复测','每个目标的一次复测','仅在前后口径可比时解读变化量，不能据此判断因果。',
        '事项标识 决定标识 目标标识 组织标识 影响方 指标代码 度量单位 基线值 目标值 验收条件 计划复测日 复测标识 实际复测日 观测值 可比标记 副作用 复测结论 变化量'),
    'mart.post_occupancy': ('岗位在岗人数','每个岗位位置','各类任职可能重合，合计人数按人员去重。',
        '岗位位置标识 组织标识 岗位类别标识 统计基准日 主岗人数 其他任职人数 借调人数 去重在岗人数'),
    'mart.practice_window': ('培训实践窗口','每人每次培训的一项技能','观察期未结束和未找到实践记录须分别解释。',
        '培训技能标识 人员标识 技能标识 学习日期 窗口截止日 统计基准日 首次确认实践日'),
    'mart.project_by_month': ('项目月度汇总','每人每月','项目工时已属于总投入，不能再次累加到月工时。',
        '人员标识 项目统计月份 项目数 项目角色数 月度项目投入工时'),
    'ingest.source_row': ('来源行索引','每条来源记录','按批次和行号定位。部分原文仅在原始文件保留。',
        '来源行标识 批次标识 来源键 修订版本 变更动作 变更时刻 内容摘要 来源片段 受控定位符 访问级别'),
    'ingest.lineage': ('转换依据','每组来源依据','用于追溯数据转换规则，不作为员工标签。','依据标识 映射版本 备注'),
    'ingest.lineage_input': ('来源依据关联','每条主来源或补充来源','同一依据可能有多条输入，不可当作多条业务事实。',
        '关联标识 依据标识 来源行标识 证据用途'),
}

FIELD_LABELS = {
    'core.work_month.hours':'月度实际工时', 'core.work_month.month_on':'工时统计月份',
    'core.work_month.workdays':'月度实际工作日','core.work_month.project_hours':'月度项目工时',
    'core.education.degree':'登记学位','core.education.education_level':'登记学历',
    'core.employment.from_on':'劳动关系开始日','core.job_version.title':'登记岗位名称',
    'core.person_version.display_name':'员工授权称谓',
}
RULE_NOTES = {
    'own_count':'单位按登记单位计人，含部门待核人员，排除下属公司。部门只计直接归属人员。',
    'inclusive_count':'含全部下级组织，父节点与子节点不能相加。',
    'pending':'缺部门编号时为真。保留单位归属，不推定为直属或未任职。',
    'department_comparison':'普通部门的初筛条件，管理层、分支机构不参与。仍需核对职责可比性。',
    'visible':'本级或下级有在册人员时展示，隐藏的组织仍保留在目录中。',
    'depth':'集团从 1 开始，按行政父子关系逐级递增。',
    'dept_depth':'从最近所属单位重新起算，单位为 0，一级部门为 1。',
    'display_path':'按行政层级串联展示名称。用于检索，同名部门必须按编号区分。',
    'until_on':'结束日不包含当天，空值表示未登记结束边界。',
    'month_on':'月份以月首日期表示，跨月分析必须同时使用月份和人员标识。',
    'workdays':'本月实际工作日。非正数不进入日均和饱和度分母。',
    'standard_hours':'缺少标准工时不得按零处理。标签可另行明确每日标准小时数。',
    'project_hours':'项目工时是总工时的组成部分，不得重复计入。',
    'utilization':'实际工时除以标准工时的比值。分母缺失或为零时无值。',
    'grade':'按来源方案与期间区分等级。未登记不等于不合格。',
    'degree':'按单条教育经历登记，不能凭学历推断学位。',
    'education_level':'一人可有多条教育经历，不代表已核准最高学历。',
    'work_start':'参加工作日期，不是进入当前单位的日期。',
    'lineage_id':'关联转换依据，可查主来源和补充来源，不作为人员编号。',
    'person_id':'跨表按人员标识关联。连接多条明细前先统一统计粒度。',
}
TABLE_NOTES = {
    'core.work_month':'仅使用已结算的完整月份。按人员、月份、核算制度核对唯一性。',
    'core.employment':'同一人可能存在跨单位关系，不能按关系条数计算在册人数。',
    'core.education':'按经历登记，完成日期、学历和学位分开判断，不能推断已核验。',
    'core.org':'含历史身份与来源分组。查当前名称和层级请使用标准组织名录。',
    'core.trip':'按人员和行程去重。登记行程不代表已确认实际出行。',
    'core.acceptance':'没有验收记录时无法判定成果是否被采用。',
}


def standard_schema(db):
    return db.execute("""SELECT table_schema,table_name,column_name,data_type
        FROM information_schema.columns WHERE table_catalog=current_database()
        ORDER BY table_schema,table_name,ordinal_position""").fetchall()


def dictionary(db):
    schema = standard_schema(db)
    if hashlib.sha256(repr(schema).encode()).hexdigest() != STANDARD_SCHEMA:
        raise ValueError('Incompatible HR schema')
    metadata = db.execute("""SELECT t.table_schema||'.'||t.table_name,t.table_comment,
        c.column_name,c.data_type,c.column_comment FROM information_schema.tables t
        JOIN information_schema.columns c USING(table_catalog,table_schema,table_name)
        WHERE t.table_catalog=current_database() ORDER BY 1,c.ordinal_position""").fetchall()
    columns = defaultdict(list)
    grains = {}
    for name, grain, col, kind, comment in metadata:
        columns[name].append((col,kind,comment))
        grains[name] = grain
    if set(columns) != TABLE_LABELS.keys() | VIEW_LABELS.keys():
        raise ValueError('Unexpected HR sources')
    tables, fields = {}, {}
    for name in [*VIEW_LABELS,*TABLE_LABELS]:
        tracing = name.startswith('ingest.')
        if name in VIEW_LABELS:
            title,grain,note,names = VIEW_LABELS[name]
            labels = names.split()
            topic = '来源追溯' if tracing else '业务视图'
        else:
            title,topic = TABLE_LABELS[name]
            grain = grains[name]
            labels = [comment for _,_,comment in columns[name]]
            note = TABLE_NOTES.get(name, '按本表记录粒度使用。多条明细关联前先去重或汇总。')
        if tracing:
            note = '用于来源追溯，只展示元数据和非空数量，不作为标签输入。'
        tables[name] = dict(label=title,topic=topic,grain=grain,note=note,view=name in VIEW_LABELS,
                            usage='追溯' if tracing else '业务')
        for (column,kind,_),label in zip(columns[name],labels,strict=True):
            path = name+'.'+column
            if not label or not grain:
                raise ValueError('Missing HR field meaning')
            label = FIELD_LABELS.get(path,label)
            if column.endswith('_hours') or column=='hours':
                unit = '小时/日' if column=='daily_hours' else '小时'
            elif column=='workdays':
                unit = '天'
            else:
                unit = '人' if label.endswith('人数') else ''
            detail = RULE_NOTES.get(column, note)
            fields[name,column] = (kind,label,unit,detail)
    return tables,fields
