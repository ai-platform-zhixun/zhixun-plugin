"""Exercise the front end using only the two versioned data files."""
import json
import os
import sys
import tempfile
from pathlib import Path
import duckdb

reader = {'__name__': 'test'}
for name in ('profile_metrics','roster_cases', 'portrait_source','profile_queries','standard_semantics','standard_catalog','profile_store','tag_workflow','field_rules','read_profile'):
    exec(Path('runtime',name+'.py').read_text(encoding='utf8'),reader)
source = Path('data/engine/hr-data.duckdb').resolve()
sys.argv = ['test',str(source)]
with tempfile.TemporaryDirectory() as tmp, duckdb.connect(str(source), read_only=True,
        config={'enable_external_access':False,'threads':2}) as db:
    os.environ['ZHIXUN_HR_TAG_HOME']=tmp
    def read(**req):
        result=reader['read_profile'](db,req)
        assert result['model']=='1.3' and result['file']=='hr-data.duckdb'
        return result
    directory=dict(op='directory',unit='',dept='',q='',segment=0,page=0,sort='organization',desc=False)
    rows=read(**directory)
    assert rows['headcount']==rows['total']==1532 and len(rows['entries'])==25
    root=read(path=[])
    # Match the selected snapshot to the earliest group appointment, including the remapped new hire.
    counts=db.execute("""
        WITH first_join AS (
            SELECT person_id, min(from_on) AS started FROM core.employment GROUP BY person_id
        ), staff AS (
            SELECT emp, IF(insight_actor='张晨', joined_company, started) AS joined
            FROM members JOIN first_join USING(person_id)
        ), results AS (
            SELECT emp, joined BETWEEN DATE '2023-11-30' AND DATE '2026-11-30' AS newcomer,
                count(DISTINCT 考核年度) FILTER (WHERE 考核等级 IS NOT NULL) AS rated,
                count(DISTINCT 考核年度) FILTER (WHERE 考核等级='优秀') AS excellent,
                count(DISTINCT 考核年度) FILTER (WHERE 考核等级 IN ('优秀','良好')) AS good
            FROM staff LEFT JOIN annual_reviews ON 工号=emp
                AND 考核年度 BETWEEN 2023 AND 2025 AND 考核年度>=year(joined)
                AND (考核日期 IS NULL OR 考核日期 BETWEEN joined AND DATE '2026-11-30')
            GROUP BY emp, joined
        )
        SELECT count(*), countif(rated=3), countif(excellent=3), countif(good=3),
               countif(newcomer), countif(newcomer AND rated>0),
               countif(newcomer AND excellent>0), countif(newcomer AND good>0)
        FROM results
    """).fetchone()
    snapshot=json.loads(Path('src/group-performance.json').read_text(encoding='utf8'))
    keys=('complete','excellent','good','newcomers','rated','newExcellent','newGood')
    assert counts[0]==root['count'] and dict(zip(keys, counts[1:], strict=True))==snapshot, counts
    assert root['count']==1532 and sum(r['count'] for r in root['units'])==1532
    assert sum(r['count'] for r in root['units'])==db.execute('SELECT count(*) FROM mart.roster').fetchone()[0]
    assert db.execute('SELECT count(*) FROM portrait_staff WHERE dept IS NULL').fetchone()[0]==13
    assert db.execute('SELECT count(distinct (unit,dept)) FROM portrait_staff WHERE dept IS NOT NULL').fetchone()[0]==81
    assert root['rollups'][0]['count']==512
    assert read(path=[root['rollups'][0]['index']])['count']==512
    assert root['masters']==593 and root['retire']==68
    assert (root['education']['硕士'],root['education']['博士'])==(523,70)
    assert sum(item['硕士']+item['博士'] for item in root['facts']['coverage'])==root['masters']
    assert sum(item['人次'] for item in root['facts']['tripPurpose'])==287
    assert root['published']==[]
    assert [f for f in root['facts']['future'] if f["事项"]=="计划轮岗"]==[{'年度':2027,'事项':'计划轮岗','人数':135}]
    assert sum(f["人数"] for f in root['facts']['future'] if f["事项"]=="预计退休")==68
    assert root['org'][1]['轮岗与预计退休交集']==4
    assert root['reports'] is None and root['reviews'] is None
    assert len(root['days'])==5 and root['hours']>0
    hq=next(i for i,u in enumerate(root['units']) if u['label']=='集团本部')
    dept=next(i for i,d in enumerate(read(path=[hq])['depts']) if d['label']=='信息科技二部')
    members=read(path=[hq,dept],roster=True)['roster']
    assert len(members)==len({m['code'] for m in members})==52
    for name in ('林嘉宁','陈岳','高帆','李安','林沐','周远航','张晨'):
        code,=[m['code'] for m in members if m['name']==name]
        match=read(**dict(directory,q=name,unit='集团本部',dept='信息科技二部'))
        assert match['total']==1 and match['entries'][0]['emp']==code
        assert read(find=name)['matches'][0]['code']==code
        profile=read(employee=code)
        basic=profile['person']['基本信息']
        assert (basic['姓名'],basic['工号'],basic['部门'])==(name,code,'信息科技二部')
        assert profile["person"]["成就信息"]["个人贡献"]
        reviews=profile["facts"]["annual"]
        if name in ("林嘉宁","陈岳","周远航","林沐"):
            assert [(r["年度"],r["等级"]) for r in reviews[-3:]]==[(y,"优秀") for y in range(2023,2026)]
        if name=="林沐":
            assert basic["职级"]=="经理" and profile["person"]["关键历练"]["晋升事件数"]>=1
            assert any("设备" in (r.get("名称") or "") for r in profile["person"]["成就信息"]["奖惩明细"])
        if name=="高帆":
            assert [r["分数"] for r in reviews[-3:]]==[81.8,86.7,92.3]
        if name=="张晨":
            assert not reviews and not profile["person"]["成就信息"]["历年考核登记"]
            assert all(str(r["日期"])>="2026-11-02" for r in profile["facts"]["courses"])
        if name=="林嘉宁":
            assert len(profile["person"]["能力素质"]["分角色反馈"])==3
        if name=="陈岳":
            assert str(basic["预计退休日"]).startswith("2027-05")
    assert db.execute("""WITH results AS (
        SELECT 工号,count(*) AS n,count(*) FILTER(WHERE 考核等级='优秀') AS hits
        FROM annual_reviews JOIN members ON emp=工号
        WHERE unit='集团本部' AND dept='信息科技二部' AND 考核年度 BETWEEN 2023 AND 2025 GROUP BY 工号)
        SELECT count(*),count(*) FILTER(WHERE hits=3) FROM results WHERE n=3""").fetchone()==(44,5)
    unit=next(i for i,u in enumerate(root['units']) if u['label']=='飞创公司')
    branch=read(path=[unit])
    assert len(branch['depts'])==14
    assert sum(r['count'] for r in branch['depts'])==402
    dep=next(i for i,t in enumerate(branch['depts']) if t['label']=='智能产品部')
    team=read(path=[unit,dep])
    roster=read(path=[unit,dep],roster=True)
    assert team['count']==len(roster['roster'])==20
    assert sum(row['新人'] for row in team['facts']['coverage'])==10
    code=roster['roster'][0]['code']
    assert read(find=code)['matches'][0]['code']==code
    employee=read(employee=code)
    assert employee['person']['基本信息']['部门']==team['depts'][dep]['label']
    for detail in ['basic','career','competency','achievement','effort']:
        assert read(employee=code,detail=detail)['detail']==detail
    for detail in ['structure','staffing','capability','workload']:
        assert read(path=[],detail=detail)['detail']==detail
    print('V1.3 portrait: roster, group, unit, department, employee and nine dimensions passed')
