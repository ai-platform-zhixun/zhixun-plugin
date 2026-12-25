"""Statistical rules from the P1 read-only HR adapter, evaluated over the local file."""
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP

ASOF = date(2026, 12, 19)
PEOPLE = ("基本信息", "关键历练", "能力素质", "成就信息", "工作投入")
COMPANY = ("组织结构", "人员配置", "组织能力", "工时投入")
EXCLUDED_MAJORS = {"", "无", "学习", "其他", "未知", "未登记", "不详"}



def select(cur,sql,params=()):
    cur.execute(sql,params)
    names = [column[0] for column in cur.description]
    return [dict(zip(names, row)) for row in cur.fetchall()]

def covered_days(spans):
    """Count inclusive dates once across overlapping or adjoining assignments."""
    total = 0
    previous_end = None
    for start, end in sorted(spans):
        start = start.toordinal()
        end = end.toordinal()
        if previous_end is not None:
            start = max(start, previous_end + 1)
        if start <= end:
            total += end - start + 1
            previous_end = end
    return total


def assessment(cur,ids,full=False,year=None):
    base=" FROM profile_v1.assessment WHERE emp=ANY(?::VARCHAR[])"
    params=(ids,)
    if year is not None:
        base+=" AND extract(year from period_start)=?"
        params=(ids,year)
    data=select(cur,"""SELECT count(distinct emp) filter(where kind='360测评') AS "360受评人数",
        count(distinct assessment_id) filter(where kind='360测评') AS "360记录数",
        count(score) AS "有效分数条数",count(grade) AS "等级条数",round(avg(score),2) AS "分项均分",
        min(period_start) filter(where kind='360测评') AS "360起期",
        max(period_start) filter(where kind='360测评') AS "360最晚起始日",
        CASE WHEN count(*) filter(where kind='360测评' and period_end is null)=0 THEN max(period_end) filter(where kind='360测评') END AS "360止期",
        count(distinct assessment_id) filter(where kind='360测评' and period_end is null) AS "360缺结束日期记录数",
        count(distinct emp) filter(where grade is not null) AS "有等级人数" """+base,params)[0]
    data["按起始年度"]=select(cur,"""SELECT kind "类型",extract(year from period_start)::int "起始年",
        count(distinct emp) "人数",count(distinct assessment_id) "记录数",count(score) "分数条数",
        count(grade) "等级条数",round(avg(score),2) "分项均分" """+base+" GROUP BY 1,2 ORDER BY 1,2",params)
    data["说明"]="年度按期间起始日。结束日期不齐，不推断结束时间。人数跨年去重。360数值分项等权，文字等级单列。旧154号分类兜底为工作能力，不能认定当前胜任或晋升资格。"
    if year is not None:
        data["限定起始年"]=year
    if not data["按起始年度"]:
        data["提示"]="筛选范围无测评记录，不能认定能力或评分为零。"
    if full:
        data["分维度"]=select(cur,"""SELECT kind "测评类型",dimension "原分类",min(period_start) "开始",max(period_start) "最晚起始日",
            count(distinct emp) "人数",count(score) "分数条数",count(grade) "等级条数",round(avg(score),2) "分项均分" """
            +base+" GROUP BY 1,2 ORDER BY 1,2",params)
        data["指标"]=select(cur,"""SELECT kind "测评类型",indicator "指标",count(distinct emp) "人数",
            count(score) "分数条数",round(avg(score),2) "均分",grade "文字等级",count(grade) "等级条数" """
            +base+" GROUP BY kind,indicator,grade ORDER BY 1,4 DESC,2,6",params)
    data["来源"]="T_HR_PERSON_SPECIAL_ASSESSMENT + DETAIL，按专项考核编号"
    return data


def outputs(cur,ids,global_scope=False):
    data=select(cur,"""SELECT count(distinct doc) filter(where origin='E9') "关联签报份数",
        count(distinct doc) filter(where origin='MKPAAS') "关联研究文稿份数",
        count(distinct emp) "关联人数",count(*) "署名关联行数",
        count(distinct doc) filter(where origin='E9' and document_date>='2026-01-01') "本年关联签报份数",
        count(distinct doc) filter(where origin='MKPAAS' and document_date>='2026-01-01') "本年关联研究文稿份数",
        min(document_date) "首份日期",max(document_date) "最近日期"
        FROM profile_v1.documents WHERE emp=ANY(?::VARCHAR[])""",(ids,))[0]
    if global_scope:
        data.update(select(cur,"""SELECT count(distinct doc) filter(where origin='E9') "签报材料总数",
            count(distinct doc) filter(where origin='MKPAAS') "研究文稿材料总数",
            count(*) filter(where emp is null) "未关联工号行数",count(*) "材料登记行数"
            FROM profile_v1.documents""")[0])
    data["任务"]=select(cur,"""SELECT count(*) "登记条数",count(distinct "工号") "涉及人数",count("角色") "有角色条数",
        count("分配日期") "有分配日期条数" FROM hr.t19 WHERE "工号"=ANY(?::VARCHAR[])""",(ids,))[0]
    data["奖惩"]=select(cur,"""SELECT "记录类型",count(*) "登记条数",count(*) filter(where "撤销标记"='Y') "已撤销",
        count(*) filter(where "发生日期" is null) "日期缺失",
        count(*) filter(where "撤销标记"='N' and "发生日期" between '2024-01-01' and '2026-12-19') "近三年未撤销条数"
        FROM hr.t12 WHERE "工号"=ANY(?::VARCHAR[]) AND ("发生日期" is null or "发生日期"<='2026-12-19') GROUP BY 1 ORDER BY 1""",(ids,))
    data["说明"]="T_HR_PERSON_DOCUMENT按READY来源E9签报、MKPAAS研究文稿及文档编号去重。全库材料总数包含未关联记录，不能累加个人署名推算。另查任务和奖惩，角色、署名或任务完成状态均不能单独认定个人贡献。"
    return data


def timeline(cur,key):
    jobs=select(cur,"""SELECT scope "范围",assignment "任职类型",starts "开始",ends "登记结束",
      CASE WHEN starts is not null THEN least(ends,DATE '2026-12-19') END "计至",employer "雇主",org "组织",
      department "部门",post "岗位",grade "职级",change_type "变动"
      FROM profile_v1.history WHERE emp=? ORDER BY starts DESC NULLS LAST,ends DESC,org,post""",(key,))
    movement=select(cur,"""SELECT event_day "业务日",effective_day "生效日",reason "原因",kind "类别",
        old_department "原部门",new_department "新部门",old_post "原岗位",new_post "新岗位",old_grade "原职级"
        FROM profile_v1.movement WHERE emp=? ORDER BY effective_day DESC,event_day DESC,event_no DESC""",(key,))
    grades=select(cur,"""SELECT "职级","生效日期","截止日期","职级起始日期" FROM hr.t17
        WHERE "工号"=? AND "生效日期"<=date '2026-12-19' ORDER BY "生效日期" DESC,row_no DESC""",(key,))
    summary=select(cur,"""SELECT
        count(distinct dept_id) filter(where scope='GROUP_INTERNAL' and assignment='主要任职') "主任职有编号部门数",
        count(*) filter(where scope='EXTERNAL_SECONDMENT') "外派履历条数",
        count(*) filter(where starts is null) "缺起始日条数" FROM profile_v1.history WHERE emp=?""",(key,))[0]
    spans = [(v["开始"], v["计至"]) for v in jobs if v["开始"] and v["计至"]
             and v["范围"] == "GROUP_INTERNAL" and v["任职类型"] == "主要任职"]
    summary["内部主任职去重日数"] = covered_days(spans) if spans else None
    summary.update(任职履历=jobs,异动=movement,职级变动=grades,说明="任职履历、职级历史和异动分别列示。任职区间含首尾，交叠日去重。缺起始不计时长，外派与抽调不相加。")
    return summary


def ratio(a,b):
    return float((Decimal(a)*100/Decimal(b)).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)) if b else None


def mean(nums):
    xs=[Decimal(v) for v in nums if v is not None]
    return float((sum(xs)/len(xs)).quantize(Decimal('0.01'),rounding=ROUND_HALF_UP)) if xs else None


def bands(v,cuts,names):
    if v is None or v<0:
        return "未登记"
    return names[sum(v>=n for n in cuts)]


def months(d):
    if not d or d>ASOF:
        return None
    return (ASOF.year-d.year)*12+ASOF.month-d.month-(ASOF.day<d.day)


def distribution(staff,field):
    counts=Counter((field(s) if callable(field) else s[field]) or "未登记" for s in staff)
    return dict(sorted(counts.items(),key=lambda x:(-x[1],x[0])))


def merge_majors(values):
    # 同频专业整组处理，“其他”合并后必须严格小于10%。
    merged=values.copy()
    total=sum(values.values())
    eligible=defaultdict(list)
    for label,count in values.items():
        if label not in ("其他","未登记"):
            eligible[count].append(label)
    combined=values.get("其他",0)
    keys=[]
    for n,same in sorted(eligible.items()):
        after=combined+n*len(same)
        if 10*after>=total:
            break
        keys+=same
        combined=after
    if keys and ("其他" in values or len(keys)>1):
        for k in keys:
            del merged[k]
        merged["其他"]=combined
    return merged


def birth_region(place):
    if not place or place in ("未知","未登记"):
        return "未登记"
    if any(x in place for x in ("大连","瓦房店","普兰店","庄河","长海县","旅顺","金州区")):
        return "大连及下辖"
    if place.startswith(("辽宁","吉林","黑龙江","沈阳","长春","哈尔滨","鞍山","丹东","抚顺","营口","锦州","铁岭","盘锦","辽阳","本溪","阜新","葫芦岛","大庆","齐齐哈尔","牡丹江")):
        return "东北其他已识别"
    return "其他或待核地名"


def structure(staff,full=False):
    n=len(staff)
    ages=[s["years"] for s in staff if s["years"] is not None]
    masters=sum(s["edu"] in ("硕士","博士") for s in staff)
    data={"在册人数":n,"性别":distribution(staff,"sex"),"学历分类":distribution(staff,"edu"),
          "硕士及以上人数":masters,"硕士及以上占比%":ratio(masters,n),"年龄有效人数":len(ages),
          "平均年龄":round(Decimal(sum(ages))/len(ages),2) if ages else None,
          "最小周岁":min(ages,default=None),"最大周岁":max(ages,default=None),
          "基本年龄段":distribution(staff,"band"),"职级分类":distribution(staff,"grade_group"),
          "职级未登记人数":sum(not s["grade"] for s in staff),"当日工作状态":distribution(staff,"work_status")}
    if full:
        data.update(单位=distribution(staff,"unit"),人员类别=distribution(staff,"category"),
            六档年龄=distribution(staff,lambda r:bands(r["years"],[36,41,46,51,56],["≤35","36–40","41–45","46–50","51–55",">55"])),
            中层平均年龄=mean(r["years"] for r in staff if r["grade"] in ("总监","副总监")),
            中层有效年龄人数=sum(r["years"] is not None and r["grade"] in ("总监","副总监") for r in staff),
            出生地线索=distribution(staff,lambda r:birth_region(r["birthplace"])),
            党群分类=distribution(staff,"affiliation"),民族分类=distribution(staff,"ethnic"),
            专业类别=merge_majors(distribution(staff,"major")),原职级=distribution(staff,"grade"),
            集团工龄=distribution(staff,"tenure_band"),
            现部门连续年限=distribution(staff,lambda r:bands(months(r["dept_start"]),[12,36,60,120],["不足1年","1至不满3年","3至不满5年","5至不满10年","10年及以上"])),
            说明="出生地按地名文本初分，非行政区划核定。党群按有效登记聚合，党员含预备党员。专业低频同数整组合并严格小于10%，不并未登记。中层按总监和副总监，缺职级不推断。")
    return data


def staffing(cur,staff,ids):
    rotation=[r["rotation_due"] for r in staff if r["rotation_due"]]
    retire=[r["retirement"] for r in staff if r["retirement"]]
    future=sum(ASOF<d<=date(2029,12,19) for d in retire) if retire else None
    result={"截至本年末计划轮岗人数":sum(d<=date(2026,12,31) for d in rotation) if rotation else None,
            "截至次年末计划轮岗人数":sum(d<=date(2027,12,31) for d in rotation) if rotation else None,
            "计划日早于快照人数":sum(d<ASOF for d in rotation) if rotation else None,
            "无计划日期人数":len(staff)-len(rotation),"无个人快照人数":sum(not s["has_profile"] for s in staff),
            "轮岗日期有效人数":len(rotation),"当前抽调人数":sum(s["dispatched"] for s in staff),
            "未来三年预计退休人数":future,"未来三年预计退休占比%":ratio(future,len(staff)) if future is not None else None,
            "预计退休日期缺失人数":len(staff)-len(retire)}
    result.update(select(cur,"""SELECT count(distinct emp) filter(where kind='EMPENROLL') "本年入职且当前在册人数",
        count(distinct emp) filter(where reason='轮岗') "年内已轮岗人数",
        count(*) filter(where reason='轮岗') "年内轮岗事件数",
        count(distinct emp) filter(where reason='晋升') "年内晋升人数",
        count(distinct emp) filter(where reason like '%转任%') "年内转任人数",
        count(distinct emp) filter(where reason in ('晋升','干部任职','提拔')
         and regexp_matches(new_post,'总监([（(].*[）)])?$') and old_post is not null
         and NOT regexp_matches(old_post,'总监([（(].*[）)])?$')) "年内提拔中层有证人数"
        FROM profile_v1.movement WHERE emp=ANY(?::VARCHAR[]) and event_day>='2026-01-01'""",(ids,))[0])
    result["说明"]="年内按业务日且已生效、当前在册去重，非历史部门归属。抽调按最近启停记录，预计返回不算结束。计划轮岗按同日计划日期累计含过期，不认定实际逾期。退休按未来满三年。无核定编制与完整晋升条件，不提供空缺、待晋升人数。"
    return result


def workload(staff):
    weeks=sum(s["weeks"] or 0 for s in staff)
    punches=sum(s["punches"] or 0 for s in staff)
    minutes=sum(s["minutes_sum"] or 0 for s in staff)//punches if punches else None
    trips=[s["trips"] for s in staff if s["trips"] is not None]
    leaves=[s["leave_days"] for s in staff if s["leave_days"] is not None and s["leave_days"]>=0]
    return {"平均周工时":float((Decimal(str(sum(s["total_hours"] or 0 for s in staff)))/weeks).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)) if weeks else None,
            "有效人周":weeks,"平均下班时间":f"{minutes//60:02d}:{minutes%60:02d}" if minutes is not None else None,
            "有效打卡条数":punches,"年内已完成出差次数":sum(trips) if trips else None,
            "人均休假天数":mean(leaves),"休假有效人数":len(leaves),"演示标记人数":sum(s["is_demo"] is True for s in staff),
            "说明":"按同日工作摘要，年内至统计日。仅有效人周和打卡，工作量不能推断效率或个人表现。"}


def credentials(cur,ids):
    data=select(cur,"""SELECT count(*) "资格记录数",count(distinct "工号") "有资格登记人数",
        count("到期年度") "到期年度有值条数",count("撤销年度") "撤销年度有值条数"
        FROM hr.t11 WHERE "工号"=ANY(?::VARCHAR[])""",(ids,))[0]
    data["资格类别"]=select(cur,"""SELECT coalesce("资格类型",'未登记') "类型",count(*) "记录数",
        count(distinct "工号") "人数" FROM hr.t11 WHERE "工号"=ANY(?::VARCHAR[]) GROUP BY 1 ORDER BY 2 DESC,1""",(ids,))
    data["边界"]="资格登记不证明有效或实际胜任。岗位要求、培训和成果验收未提供；无记录不等于无能力。"
    return data


def history_grades(cur,ids,person):
    # 只用明确考核年度，年内多条时不擅自决定最终等级。
    return select(cur,'''SELECT "考核年度" "年度","考核等级" "登记等级",
      count(*) "条数",count(distinct "工号") "人数" FROM hr.t07
      WHERE "工号"=ANY(?::VARCHAR[]) AND "考核年度" BETWEEN 1900 AND 2026
      AND ("考核日期" IS NULL OR "考核日期"<='2026-12-19') AND "考核等级" IS NOT NULL
      GROUP BY 1,2 ORDER BY 1 DESC,2''',(ids,))


def work(cur,staff,ids,detail):
    base=workload(staff)
    result={k:v for k,v in base.items() if k not in ("说明","人均休假天数","演示标记人数") and v is not None}
    result["人均休假天数" if len(ids)>1 else "休假天数"]=base["人均休假天数"]
    result["完整周"]="2026-12-07至12-13"
    result["工作摘要演示标记人数"]=base["演示标记人数"]
    if base["有效人周"]:
        result["完整周合计小时"]=round(sum(s["total_hours"] or 0 for s in staff if s["weeks"]),2)
    if detail:
        if len(ids)==1:
            result["日班登记"]=select(cur,'''SELECT work_day "日期",day_in "上班",day_out "下班",hours "登记小时"
              FROM profile_v1.display_days WHERE emp=? AND hours BETWEEN 0 AND 24 ORDER BY work_day''',(ids[0],))
        else:
            result["日班登记"]=select(cur,'''SELECT work_day "日期",count(*) "有记录人数",
              round(avg(hours),2) "登记日均小时" FROM profile_v1.display_days
              WHERE emp=ANY(?::VARCHAR[]) AND hours BETWEEN 0 AND 24 GROUP BY 1 ORDER BY 1''',(ids,))
    return result


def individual(cur,s,d):
    emp=s["emp"]
    ids=[emp]
    parts={}
    if not d or d==PEOPLE[0]:
        basic=select(cur,'''SELECT "姓名","工号","周岁","主档岗位" "登记岗位","职级","最高学历","最高学位",
          "最高学历院校","专业","参加工作日期","加入公司日期" FROM hr.people WHERE "工号"=?''',(emp,))[0]
        if basic.get("专业") in EXCLUDED_MAJORS:
            basic.pop("专业")
        basic.update(司龄整月=months(s["joined_company"]),现岗整月=months(s["post_start"]),
                     现职级整月=months(s["grade_start"]),预计退休日=s["retirement"],计划轮岗日=s["rotation_due"])
        if d:
            basic["教育经历"]=select(cur,'''SELECT school "学校",major "专业",education "学历",degree "学位",
              start_date "起始",finish "截至" FROM profile_v1.education WHERE emp=? ORDER BY start_date NULLS LAST''',(emp,))
            for school in basic["教育经历"]:
                if school.get("专业") in EXCLUDED_MAJORS:
                    school.pop("专业")
        parts[PEOPLE[0]]=basic
    if not d or d==PEOPLE[1]:
        exp=timeline(cur,emp)
        jobs=[{k:v[k] for k in ("岗位","开始","计至","任职类型","变动") if v[k] is not None} for v in exp["任职履历"] if v["岗位"] and v["开始"]]
        moves=[{k:v[k] for k in ("生效日","原因","原岗位","新岗位") if v[k]} for v in exp["异动"]]
        parts[PEOPLE[1]]=dict(内部主任职累计天数=exp["内部主任职去重日数"],外派履历条数=exp["外派履历条数"],内部主任职不同岗位名称数=s["posts"],晋升事件数=s["promoted"],轮岗事件数=s["rotated"],
                                任职段=jobs if d else jobs[:2],异动= moves if d else moves[:2])
    if not d or d==PEOPLE[2]:
        parts[PEOPLE[2]]={"资格登记条数":credentials(cur,ids)["资格记录数"]}
        if d:
            parts[PEOPLE[2]]["资格"]=select(cur,'''SELECT "资格名称","资格等级","颁发日期" FROM hr.t11 WHERE "工号"=? ORDER BY "颁发日期" DESC NULLS LAST''',(emp,))
        parts[PEOPLE[2]]["测评登记"]=evaluations(cur,ids,bool(d))
        if True:
            parts[PEOPLE[2]]["模拟自述技能"]=select(cur,'SELECT skill_name "技能",skill_level "自述程度" FROM profile_v1.sim_skills WHERE emp=? ORDER BY skill_name',(emp,))
    if not d or d==PEOPLE[3]:
        acts=outputs(cur,ids)
        parts[PEOPLE[3]]={k:v for k,v in acts.items() if k in ["关联签报份数","关联研究文稿份数","本年关联签报份数","本年关联研究文稿份数","奖惩"]}
        part=parts[PEOPLE[3]]
        grades=history_grades(cur,ids,True)
        part["历年考核登记"]=grades if d else [r for r in grades if r["年度"]==grades[0]["年度"]]
        for item in part["奖惩"]:
            item.pop("近三年未撤销条数",None)
        if d:
            part["任务登记"]=select(cur,'''SELECT DISTINCT "任务名称" FROM hr.t19 WHERE "工号"=? AND "任务名称" IS NOT NULL ORDER BY 1''',(emp,))
            if True:
                part["任务登记"]=select(cur,'SELECT task_name "任务名称",responsibility_role "角色",assigned_date "分配日",actual_end_date "完成日",task_status_source "状态" FROM profile_v1.sim_tasks WHERE emp=? ORDER BY assigned_date DESC,task_name',(emp,))
    if not d or d==PEOPLE[4]:
        parts[PEOPLE[4]]=work(cur,[s],ids,bool(d))
    return parts


def evaluations(cur,ids,detail):
    a=assessment(cur,ids)
    r={"360受评人数":a["360受评人数"],"按起始年度":a["按起始年度"]}
    if detail:
        r["分项"]=select(cur,'''SELECT extract(year from period_start)::int "起始年",kind "类型",indicator "分项",
          count(distinct emp) "人数",count(score) "分数条数",round(avg(score),2) "分项均分",grade "等级"
          FROM profile_v1.assessment WHERE emp=ANY(?::VARCHAR[]) GROUP BY 1,2,3,7 ORDER BY 1 DESC,2,3,7''',(ids,))
    return r


def organization(cur,staff,d):
    ids=[r["emp"] for r in staff]
    parts={}
    if not d or d==COMPANY[0]:
        s=structure(staff,True)
        part={k:s[k] for k in ("在册人数","性别","基本年龄段","学历分类","平均年龄","年龄有效人数","职级未登记人数")}
        if d:
            part.update({k:s[k] for k in ("最小周岁","最大周岁","六档年龄","职级分类","党群分类","民族分类")})
            majors=select(cur,'''SELECT "专业",count(*) "人数" FROM hr.people WHERE "工号"=ANY(?::VARCHAR[])
                AND "专业" IS NOT NULL AND "专业"<>ALL(?::VARCHAR[]) GROUP BY 1 ORDER BY 2 DESC,1''',(ids,sorted(EXCLUDED_MAJORS)))
            part["专业名称前十"]=majors[:10]
            part["专业名称可列人数"]=sum(r["人数"] for r in majors)
            part["专业缺失或占位人数"]=len(ids)-part["专业名称可列人数"]
            part["学位登记"]=distribution(staff,"degree")
            part["岗位人数前十"]=dict(Counter(s["post"] for s in staff).most_common(10))
            part["中层六档年龄（按总监及副总监）"]=distribution([s for s in staff if s["grade"] in ("总监","副总监")],
                  lambda s:bands(s["years"],[36,41,46,51,56],["≤35","36–40","41–45","46–50","51–55",">55"]))
            part["业务序列内职级"]=distribution([s for s in staff if s["grade_group"]=="业务序列"],"grade")
        part["司龄"]=distribution(staff,lambda s:bands(s["company_years"],[3,5,10,15,20],["不足3年","3至不足5年","5至不足10年","10至不足15年","15至不足20年","20年以上"]))
        part["现岗连续年限"]=distribution(staff,lambda s:bands(s["post_years"],[1,3,5,10],["不足1年","1至不足3年","3至不足5年","5至不足10年","10年以上"]))
        parts[COMPANY[0]]=part
    if not d or d==COMPANY[1]:
        part=staffing(cur,staff,ids)
        part.pop("说明")
        part["状态"]=distribution(staff,"work_status")
        part["快照次日至次年末计划轮岗人数"]=sum("至明年底有轮岗计划" in s["tags"] for s in staff)
        part["轮岗提示"]="累计包含早于快照的计划日，非待办或逾期。"
        part["未来三年预计退休分年"]=dict(sorted(Counter(s["retirement"].year for s in staff if s["retirement"] and ASOF<s["retirement"]<=date(2029,12,19)).items()))
        part["预计日已至仍在册人数"]=sum(bool(s["retirement"] and s["retirement"]<=ASOF) for s in staff)
        parts[COMPANY[1]]=part
    if not d or d==COMPANY[2]:
        cert=credentials(cur,ids)
        acts=outputs(cur,ids)
        part={k:cert[k] for k in ("资格记录数","有资格登记人数")}
        part.update({k:acts[k] for k in ("关联签报份数","关联研究文稿份数","关联人数")})
        part.update(任务登记条数=acts["任务"]["登记条数"],任务登记人数=acts["任务"]["涉及人数"],
                    历史360受评人数=sum("有360测评" in s["tags"] for s in staff))
        if d:
            part["资格类别"]=cert["资格类别"]
            part["测评登记"]=evaluations(cur,ids,True)["按起始年度"]
            part["有明确年度的考核登记"]=history_grades(cur,ids,False)
        if True:
            part["模拟技能登记人数"]=select(cur,"SELECT count(DISTINCT emp) n FROM profile_v1.sim_skills WHERE emp=ANY(?::VARCHAR[])",(ids,))[0]["n"]
        parts[COMPANY[2]]=part
    if not d or d==COMPANY[3]:
        parts[COMPANY[3]]=work(cur,staff,ids,bool(d))
    return parts
