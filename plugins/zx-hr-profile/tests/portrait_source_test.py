"""Exercise the front end using only the two versioned data files."""
import os
import sys
import tempfile
from pathlib import Path
import duckdb

reader = {'__name__': 'test'}
for name in ('profile_metrics','portrait_source','profile_queries','standard_semantics','standard_catalog','profile_store','tag_workflow','field_rules','read_profile'):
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
    assert root['count']==1532 and sum(r['count'] for r in root['units'])==1532
    assert sum(r['count'] for r in root['units'])==db.execute('SELECT count(*) FROM mart.roster').fetchone()[0]
    assert db.execute('SELECT count(*) FROM portrait_staff WHERE dept IS NULL').fetchone()[0]==23
    assert db.execute('SELECT count(distinct (unit,dept)) FROM portrait_staff WHERE dept IS NOT NULL').fetchone()[0]==88
    assert root['rollups'][0]['count']==512
    assert read(path=[root['rollups'][0]['index']])['count']==512
    assert root['masters']==592 and root['retire'] is None
    assert root['published']==[] and root['facts']['future']==[]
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
        basic=read(employee=code)['person']['基本信息']
        assert (basic['姓名'],basic['工号'],basic['部门'])==(name,code,'信息科技二部')
    unit=next(i for i,u in enumerate(root['units']) if u['label']=='飞创公司')
    branch=read(path=[unit])
    assert len({r['label'] for r in branch['depts'] if '综合部' in (r['label'] or '')})>=2
    assert sum(r['count'] for r in branch['depts'])==402
    dep=next(i for i,t in enumerate(branch['depts']) if t['label']=='北京分公司 / 综合部')
    team=read(path=[unit,dep])
    roster=read(path=[unit,dep],roster=True)
    assert team['count']==len(roster['roster'])==7
    code=roster['roster'][0]['code']
    assert read(find=code)['matches'][0]['code']==code
    employee=read(employee=code)
    assert employee['person']['基本信息']['部门']==team['depts'][dep]['label']
    for detail in ['basic','career','competency','achievement','effort']:
        assert read(employee=code,detail=detail)['detail']==detail
    for detail in ['structure','staffing','capability','workload']:
        assert read(path=[],detail=detail)['detail']==detail
    print('V1.3 portrait: roster, group, unit, department, employee and nine dimensions passed')
