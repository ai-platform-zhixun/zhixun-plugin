"""Check the actual session-only projection used by the packaged profile reader."""
from pathlib import Path
import duckdb
import sys
import tempfile
import os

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
    gaps = db.execute("""SELECT count(*) FROM (
        SELECT 工号, 考核方案 FROM annual_reviews GROUP BY ALL
        HAVING max(考核年度)-min(考核年度)+1<>count(DISTINCT 考核年度) OR count(绩效分数)<>count(*)
    )""").fetchone()[0]
    assert not gaps, gaps
    assert not db.execute("SELECT count(*) FROM journeys WHERE destination IS NULL OR trim(destination)=''").fetchone()[0]
    assert sum(r['人次'] for r in root['facts']['destinations'] if r['月份']=='2026-11')==287
    assert db.execute("SELECT count(*) FROM annual_reviews JOIN members ON emp=工号 WHERE insight_actor='张晨'").fetchone()[0]==0
    print("PASS annual records and destinations")
