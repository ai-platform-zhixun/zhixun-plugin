"""End-to-end checks for the local head-office edition. Never log workbook data."""
import os,sys,duckdb,base64,json,hashlib,re
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'runtime'))
from portrait_v2 import v2_read,v2_approved,V2_GRADE_SHA,V2_DEMO_FILE,V2_DEMO_SHA

def check(db,query):
    with db.cursor() as view:
        result=v2_read(view,query)
    json.dumps(result,default=str,ensure_ascii=True,allow_nan=False)
    if 'profile' in result:
        visible=json.dumps(result['profile'],default=str,ensure_ascii=False)
        assert not any(t in visible for t in ('演示','为模拟','模拟分工','模拟数据','模拟汇总','本地资料','人员来源','资料来源','本部花名册','原表'))
        for s in result['profile']['sections']:
            for t in s['tables']:
                assert all(len(r['values'])==len(t['columns']) for r in t['rows'])
    return result

def main():
    p=Path(os.environ['ZHIXUN_HR_DATA_DIR'])/'engine'/'hr-data.duckdb'
    assert v2_approved(p) and not v2_approved(p,allow_roster=False)
    before=p.stat().st_size
    with duckdb.connect(str(p),read_only=True,config={'enable_external_access':False,'threads':2}) as db:
        root=check(db,{})
        with p.open('rb') as stream:
            revision=hashlib.file_digest(stream,'sha256').hexdigest()[:32]
        assert root['revision']==revision
        annual=('O29',) in db.execute('SHOW TABLES').fetchall()
        assert os.environ.get('HR_VERIFY_ANNUAL')!='1' or annual
        cleaned=annual or len(root['directory'])==1081
        assert os.environ.get('HR_VERIFY_CLEAN')!='1' or cleaned
        group_count,headcount,groups=(1114 if annual else 1081,337,21) if cleaned else (1115,371,22)
        assert root['edition']=='local' and len(root['units'])==5 and len(root['directory'])==group_count
        with db.cursor() as view:
            try:v2_read(view,{},allow_roster=False)
            except ValueError as error:assert str(error)=='Unapproved local payload'
            else:raise AssertionError('A bundled reader accepted the local roster')
        assert all(o['label'] not in ('物业公司','市场服务公司') for o in root['units'])
        assert root['profile']['count']==group_count and len(root['profile']['bookOverview']['children'])==5
        assert 'data:image' not in json.dumps(root)
        assert len({r['id'] for r in root['directory']})==group_count
        data={e:(n,b,d,w,f,q,pic) for e,n,b,d,w,f,q,pic in db.execute("""
            select a.员工,h.显示名,a.基本信息,a.教育经历,a.工作经历,a.绩效,a.同名待核,r.照片
            from R01 a join E11 h on h.记录号=a.员工 left join R02 r on r.员工=a.员工""").fetchall()}
        focused=annual or ('O28',) in db.execute('SHOW TABLES').fetchall()
        assert os.environ.get('HR_VERIFY_FOCUS')!='1' or focused
        totals=0
        actual=set()
        for i,u in enumerate(root['units']):
            result=check(db,{'path':[i]})['profile']
            assert result['count']==u['count'] and len(result['sections'])==4
            totals+=1
            if u['label']=='集团本部':
                assert u['count']==headcount and len(root['structure'][i])==groups
                assert len(result['bookOverview']['children'])==groups
                if cleaned:
                    assert not result['bookOverview']['review'] and result['bookOverview']['photos']==headcount
                    assert all(d['count']==d['photos'] and d['count']>0 for d in result['bookOverview']['children'])
            if u['label']=='飞创公司':
                assert u['count']==(435 if annual else 402) and len(root['structure'][i])==(17 if focused else 16)
                if annual:
                    plans=result['insights']['work']['annual']
                    assert len(plans)==len({tuple(w['path']) for w in plans})==17
                    assert sum(result['insights']['team']['levels'])==435
                elif focused:
                    plans=result['insights']['work']['priorities']
                    assert len(plans)==len({tuple(w['path']) for w in plans})==17
                    assert sum(w['count'] for w in plans)==18
                    assert len(result['insights']['work']['handoffs'])==11
                    assert result['insights']['work']['met']==61 and result['insights']['work']['due']==62
            for dept in root['structure'][i]:
                path=[i,dept['index']]
                result=check(db,{'path':path})['profile']
                assert result['count']==dept['count'] and result['title']==dept['label'] and len(result['sections'])==4
                if annual and u['label']=='飞创公司':
                    w=result['insights']['work']
                    team=result['insights']['team']
                    assert sum(team['levels'])==dept['count']==sum(r['count'] for r in team['ladder'])
                    if 'staffing' in team:
                        policy=team['staffing']
                        assert 1==policy['heads'] and 1<=policy['deputies']<=policy['planned']
                        assert policy['limit']+policy['expected']==policy['managerCap']==2+(max(0,dept['count']-30)+14)//15
                        assert team['levels'][0]==1+policy['deputies']
                        assert sum(policy['bands'])==sum(policy['grades'])==dept['count']-team['levels'][0]
                        assert policy['onDuty']==dept['count']-int(dept['label']=='智能产品部')
                        assert policy['reference'] and sum(policy['reference'])==100
                    else:
                        assert team['levels'][0]==(2 if dept['label']=='智能产品部' else 1)
                    assert all(r['count']==sum(r['levels']) for r in team['ladder'])
                    assert not w.get('handoffs') and not w['upcoming']
                    assert w['annual']==[row for row in plans if row['path']==path]
                    actual.add(w['direction'])
                    if dept['label']=='技术平台部':
                        assert w['annual'][0]['next']=='业务系统上云' and dept['count']==23
                    if dept['label']=='智能产品部':
                        assert len(w['initiatives'])==13 and len(team['ladder'])==4
                elif focused and u['label']=='飞创公司':
                    w=result['insights']['work']
                    assert w['direction'] and w['goal'] and w['period']=='2026年'
                    row=next(p for p in plans if p['path']==path)
                    assert row['direction']==w['direction'] and row['due']==w['nextDue']
                    actual.add(w['direction'])
                    if dept['label']=='技术平台部':
                        assert result['count']==36 and w['direction']=='云平台建设与上线'
                        assert len(w['handoffs'])==1
                    if dept['label']=='质控部':
                        assert result['count']==8 and w['direction']=='质量效能提升'
                        assert len(w['handoffs'])==4 and w['gap']==0
                    if dept['label']=='交易产品部':
                        assert w['direction']=='新一代核心交易系统建设'
                if dept['label']=='智能产品部':
                    assert result['count']==(22 if annual else 20) and result['newcomers']==(12 if annual else 10)
                if dept['label'] in ('测试一部','测试二部'):
                    assert any(t['title']=='技能核对' for t in result['sections'][2]['tables'])
                totals+=1
        print('PASS five units,' ,totals+1,'organization profiles, 4 dimensions, head office',groups,'groups, retained exchange service teams',flush=True)
        revised=revision in ('c05cb4a729db53ff71f1926ccf3f36be','ce7cb0ef1b48eb1ed2482dfbee6f5379')
        assert totals+1==(63 if focused else 62)-(22-groups)+int(revised)
        if focused:assert len(actual)==17
        members=[m for m in root['directory'] if m.get('record')]
        assert len(members)==len(data)==headcount
        assert sum(m['record']['review'] for m in members)==(0 if cleaned else 3)
        assert sum(m['record']['photo'] for m in members)==(headcount if cleaned else 346)
        if cleaned:
            assert len({m['name'].strip().casefold().split('_')[0] for m in members})==headcount
            assert all(not re.search(r'^test\d+$|^ttt$|_',m['name'],re.I) for m in members)
        for i in range(0,len(members),12):
            ids=[r['id'] for r in members[i:i+12]]
            page=check(db,{'op':'rosterPhotos','ids':ids})
            assert page['revision']==revision
            pictures=page['photos']
            assert set(pictures)=={e for e in ids if data[e][-1]}
            assert all(base64.b64decode(v.split(',')[1])==data[e][-1] for e,v in pictures.items())
        for bad in [[],[members[0]['id']]*2,['E11-0000001'],[r['id'] for r in members[:13]]]:
            try:check(db,{'op':'rosterPhotos','ids':bad})
            except ValueError:continue
            raise AssertionError('An invalid image request succeeded')
        print('PASS all page image requests, empty, duplicate, foreign and oversized requests rejected',flush=True)
        extra=p.with_name(V2_DEMO_FILE)
        supplement=revision==V2_GRADE_SHA[:32] and extra.is_file() and hashlib.sha256(extra.read_bytes()).hexdigest()==V2_DEMO_SHA
        filled_ratings=0
        factor_count=0
        for i,m in enumerate(root['directory'],1):
            result=check(db,{'employee':m['id']})['profile']
            assert result['title']==m['name'] and len(result['sections'])==7
            factors=[t for t in result['sections'][3]['tables'] if t['title']=='五因素性格测评']
            assert len(factors)==int(supplement and m['id'] not in data)
            if factors:
                assert len(factors[0]['rows'])==1 and factors[0]['rows'][0]['values'][2]=='模拟自评'
                factor_count+=1
            if m['id'] in data:
                n,b,d,w,f,q,pic=data[m['id']]
                fields=result['bookRecord']
                assert fields['review']==q and fields['basic']==(b or '') and fields['education']==(d or '')
                assert fields['history']==w and fields['performance']==f
                assert (base64.b64decode(fields['picture'].split(',')[1]) if fields['picture'] else None)==pic
                assert not m['skills'] and m['fresh'] is None
                ratings=result['sections'][4]['tables'][0]['rows']
                assert len(ratings)==3 and all(row['values'][1] not in ('—',None) for row in ratings)
                filled_ratings+=sum(bool(row['values'][1]) for row in ratings)
                assert all(not result['sections'][k]['tables'] for k in (2,3,5,6))
            else:assert 'bookRecord' not in result
            if annual and m['department']=='智能产品部':
                assert '产假' not in json.dumps(result,default=str,ensure_ascii=False)
            if focused and m['department']=='技术平台部':
                data_text=json.dumps(result,ensure_ascii=False,default=str)
                assert '云平台' in data_text and all(t not in data_text for t in ('平台质量工程师','质量评审','缺陷复验','研发公共平台','研发效能工程师'))
            if i%400==0:print('checked',i,flush=True)
        assert filled_ratings==1
        print('PASS individual records',i,'E44',factor_count,'protected',len(data))
        print('PASS',group_count,'profiles, 7 dimensions, source evidence and unavailable fields, no synthetic ratings on local records')
    assert p.stat().st_size==before and v2_approved(p) and not Path(str(p)+'.wal').exists()
    print('PASS read-only digest, size and WAL checks')
if __name__=='__main__':main()
