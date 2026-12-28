"""Export only grouped, non-identifying values for the offline reading and tag clients."""
from pathlib import Path
import json
import sys

import duckdb


ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "src/personnel-rollup.json"


def export(db):
    all_months = """FROM employee_load l JOIN members m USING(emp)
        JOIN monthly_work w ON w.emp=l.emp AND w.month=l.month
        WHERE l.month BETWEEN '2025-12-01' AND '2026-11-01'"""
    def series(filter_sql):
        rows = db.execute("""SELECT strftime(l.month,'%Y-%m'),count(*),sum(l.days),sum(l.hours),
            round(sum(l.hours)*100/sum(l.days)/7,1),sum(w.project_hours),sum(w.trips),sum(w.leave_days),
            sum(w.annual),count(*) FILTER(WHERE w.leave_days>0),sum(l.busy),sum(l.sustained),
            count(*) FILTER(WHERE l.hours<l.days*7),count(*) FILTER(WHERE w.trips>0)
            """ + all_months + filter_sql + " GROUP BY l.month ORDER BY l.month").fetchall()
        return [dict(month=m,staff=n,days=int(d),hours=float(h),rate=rate,project=float(p),
                     visits=t,leave=a,annual=y,absent=b,busy=high,sustained=repeat,low=low,travelers=people)
                for m,n,d,h,rate,p,t,a,y,b,high,repeat,low,people in rows]

    group = series("")
    team = series(" AND m.unit='集团本部' AND m.dept='信息科技二部'")
    if len(group)!=12 or len(team)!=12 or group[-1]["staff"]!=1532 or team[-1]["staff"]!=52:
        raise ValueError("Unexpected V1.3 cohort")
    units = {}
    for unit,n,d,h,busy,repeated,delayed in db.execute("""
        SELECT unit,count(*),sum(days),sum(hours),sum(busy),sum(sustained),
          count(*) FILTER(WHERE sustained AND changes>=2)
        FROM employee_load JOIN members USING(emp) LEFT JOIN leave_changes USING(emp)
        WHERE month='2026-11-01' GROUP BY unit ORDER BY unit""").fetchall():
        units[unit] = dict(staff=n,rate=round(float(h/d)*100/7,1),busy=busy,sustained=repeated,delayed=delayed)

    pairs = db.execute("""SELECT dept,sum(hours),sum(days) FROM employee_load JOIN members USING(emp)
        WHERE month='2026-11-01' AND ((unit='集团本部' AND dept IN ('信息科技一部','信息科技二部'))
          OR (unit='飞创公司' AND dept IN ('系统部','交易产品部','技术平台部'))
          OR (unit='飞泰公司' AND dept='技术测试部'))
        GROUP BY dept ORDER BY sum(hours)/sum(days) DESC,dept""").fetchall()
    if len(pairs)!=6:
        raise ValueError("Unexpected peer cohort")
    other = [(h,d) for name,h,d in pairs if name!='信息科技二部']
    peer = round(float(sum(h for h,d in other)/sum(d for h,d in other))*100/7,1)
    departments = {name:round(float(h/d)*100/7,1) for name,h,d in pairs}
    shifts = {}
    for actor,month,days,hours,ot in db.execute("""SELECT actor,s.mo,w.workdays,w.hours,s.overtime
        FROM planned_shifts s JOIN members m ON m.insight_actor=s.actor
        JOIN monthly_work w ON w.emp=m.emp AND year(w.month)=2026 AND month(w.month)=s.mo
        ORDER BY actor,s.mo""").fetchall():
        shifts.setdefault(actor,[]).append(dict(month=month,days=int(days),hours=float(hours),ot=ot))

    def workforce(where):
        rows = db.execute("""WITH annual AS (SELECT DISTINCT emp FROM movements
              WHERE reason='晋升' AND year(event_day)=2026)
            SELECT count(*),count(annual.emp),count(retirement),count(*) FILTER(WHERE retirement<='2027-12-19'),
              count(*) FILTER(WHERE retirement<='2027-12-19' AND NOT s.ready),
              count(r.emp),count(*) FILTER(WHERE r.overlap),count(*) FILTER(WHERE c.changes>0),
              count(*) FILTER(WHERE c.changes>1),count(*) FILTER(WHERE edu='硕士'),
              count(*) FILTER(WHERE edu='博士'),count(*) FILTER(WHERE years<40)
            FROM portrait_staff p LEFT JOIN annual USING(emp) LEFT JOIN succession s USING(emp)
            LEFT JOIN next_rotation r USING(emp) LEFT JOIN leave_changes c USING(emp)
            WHERE active """ + where).fetchone()
        return dict(zip(("staff","promotions","retiring","withinYear","open","rotation","overlap",
                         "deferred","twice","masters","doctors","young"),rows,strict=True))

    def history(events, current):
        added = [0]*12
        left = [0]*12
        for month,direction,n in db.execute(events).fetchall():
            (added if direction==1 else left)[month]=n
        values=[current]*12
        for i in range(11,0,-1):
            values[i-1]=values[i]-added[i]+left[i]
        return dict(values=values,added=added,left=left)

    roster=history("""SELECT month(d),direction,count(*) FROM (
        SELECT joined_on d,1 direction FROM employment_periods
        UNION ALL SELECT left_on,-1 FROM employment_periods)
        WHERE d BETWEEN '2026-01-01' AND '2026-11-30' GROUP BY ALL""",group[-1]["staff"])
    changes="SELECT month(d),delta,count(*) FROM unit_events "
    department=history(changes+"GROUP BY ALL",team[-1]["staff"])
    frontline=history(changes+"WHERE team<>'技术管理组' GROUP BY ALL",team[-1]["staff"]-8)
    management=history(changes+"WHERE team='技术管理组' GROUP BY ALL",8)
    promoted,tech_managers=db.execute("""SELECT count(*) FILTER(WHERE management),
        count(*) FILTER(WHERE management AND dept='信息科技二部')
        FROM career_decisions JOIN members USING(emp)""").fetchone()
    return dict(group=group,team=team,units=units,peer=peer,departments=departments,
                roster=roster,department=department,frontline=frontline,management=management,
                promoted=promoted,techManagers=tech_managers,
                shifts=shifts,workforce=workforce(""),property=workforce(" AND unit='物业公司'"),
                tech=workforce(" AND unit='集团本部' AND dept='信息科技二部'"))


def main():
    sys.path.insert(0, str(ROOT / "runtime"))
    from portrait_v2 import v2_approved
    if v2_approved(ROOT / "data/engine/hr-data.duckdb"):
        print("V2 confirmed. Personnel rollups are read from DuckDB on demand.")
        return
    env = {"__name__":"rollup"}
    for name in ("profile_metrics", "roster_cases", "portrait_source", "profile_queries", "standard_semantics",
                 "standard_catalog", "profile_store", "tag_workflow", "field_rules", "read_profile"):
        exec((ROOT / "runtime" / (name+".py")).read_text(encoding="utf8"),env)
    with duckdb.connect(str(ROOT / "data/engine/hr-data.duckdb"),read_only=True,
                        config={"enable_external_access":False,"threads":2}) as db:
        env["prepare_portrait"](db,env["INSIGHT_RELEASE"])
        result = export(db)
    if sys.argv[1:] == ["--write"]:
        TARGET.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    elif sys.argv[1:] or json.loads(TARGET.read_text(encoding="utf8")) != result:
        raise SystemExit("Personnel projection drift. Inspect the roster and regenerate with --write.")
    print("Monthly aggregates checked",result["group"][-1],"department",result["team"][-1])


if __name__=="__main__":
    main()
