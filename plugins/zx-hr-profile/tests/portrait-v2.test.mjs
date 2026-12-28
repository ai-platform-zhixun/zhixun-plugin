import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFile,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {apply} from '../dist/index.js'
function endpoint() {
  let api
  apply({effect:f=>f(),get:()=>({fetch:{register:r=>{api=r;return ()=>{}}}})})
  return body=>api.fetch(new Request('http://localhost'+api.path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}))
}
test('V2 only accepts a scoped simulation request, never a client query or file',async()=>{
  const post=endpoint()
  for(const request of [{op:'selfPreview'}, {op:'selfPreview',employee:'E11-0000001',path:[]},{op:'selfPreview',employee:'x'}, {path:[],sql:'select 1'}])
    assert.equal((await post(request)).status,400)
})
test('V2 fixed DuckDB, directory, employee evidence, privacy and idempotent reads',{skip:process.env.HR_VERIFY_V2!=='1'},async()=>{
  const post=endpoint()
  const get=async b=>{const r=await post(b);assert.equal(r.status,200);return r.json()}
  const file=resolve(process.env.ZHIXUN_HR_DATA_DIR??'data','engine/hr-data.duckdb')
  const digest=async()=>createHash('sha256').update(await readFile(file)).digest('hex')
  const before=await digest()
  const root=await get({path:[],tags:[]})
  assert.equal(root.model,'2.0')
  const book=root.edition==='local'
  const annual=book && root.directory.some(m=>m.unit==='飞创公司' && m.specialty)
  if(process.env.HR_VERIFY_ANNUAL==='1')assert.ok(annual)
  const cleaned=book && (annual || root.directory.length===1081)
  if(process.env.HR_VERIFY_CLEAN==='1')assert.ok(cleaned)
  assert.equal(root.directory.length,annual?1114:cleaned?1081:book?1115:1532)
  if(book)assert.equal(root.revision,before.slice(0,32))
  if (process.env.HR_VERIFY_LOCAL_BOOK==='1') assert.ok(book)
  if (book) {
    const hq=root.directory.filter(m=>m.unit==='集团本部')
    assert.equal(hq.length,cleaned?337:371)
    assert.equal(new Set(hq.map(m=>m.record.number)).size,hq.length)
    assert.ok(hq.every(m=>!m.job&&!m.skills&&m.fresh==null))
    assert.equal(hq.filter(m=>m.record.review).length,cleaned?0:3)
    assert.equal(hq.filter(m=>m.record.photo).length,cleaned?337:346)
    if(cleaned){
      assert.equal(new Set(hq.map(m=>m.name.normalize('NFKC').trim().split('_')[0])).size,hq.length)
      assert.ok(hq.every(m=>!/^ttt$|^test\d+$|_/i.test(m.name)))
      assert.equal(new Set(hq.map(m=>m.department)).size,21)
      assert.ok(hq.every(m=>m.record.photo && !m.record.review))
    }
    assert.ok(!JSON.stringify(root).includes('data:image/'))
    const ids=hq.slice(0,12).map(m=>m.id)
    const response=await post({op:'rosterPhotos',ids})
    assert.equal(response.status,200)
    assert.equal(response.headers.get('cache-control'),'no-store')
    const {photos,revision}=await response.json()
    assert.equal(revision,root.revision)
    assert.ok(hq.slice(0,12).every(m=>!!photos[m.id]===m.record.photo))
    assert.ok(Object.keys(photos).every(k=>ids.includes(k)))
    for(const bad of [[],[ids[0],ids[0]],['?'],hq.slice(0,13).map(m=>m.id)]){
      assert.equal((await post({op:'rosterPhotos',ids:bad})).status,400)
    }
    assert.equal((await post({op:'rosterPhotos',ids,path:[]})).status,400)
    assert.equal((await post({op:'rosterPhotos',ids:[root.directory.find(m=>m.unit==='飞创公司').id]})).status,503)
  }
  const unit=root.units.findIndex(v=>v.label==='飞创公司')
  assert.equal(root.units[unit].count,annual?435:402)
  const services=book||['6afb36823f03c7921d0f060f0cee5aa8','00e8ea128e21159cac813b9c0386ed2f'].includes(root.revision)
  if(process.env.HR_VERIFY_SERVICES==='1')assert.ok(services)
  const focused=root.structure[unit].some(d=>d.label==='质控部')
  assert.equal(root.structure[unit].length,focused?17:services?16:14)
  if(services){
    const fc=root.directory.filter(m=>m.unit==='飞创公司')
    assert.equal(new Set(fc.map(m=>m.id)).size,annual?435:402)
    if(annual){
      const sizes={'交易产品部':44,'结算产品部':36,'业务产品部':44,'数据产品部':35,'办公产品部':44,'金融产品部':18,
        '智能产品部':22,'技术平台部':23,'测试一部':44,'测试二部':43,'质控部':16,'系统部':28,
        '办公室':13,'财务部':6,'人力资源部':9,'审计部':5,'纪检办公室':5}
      assert.deepEqual(Object.fromEntries(root.structure[unit].map(d=>[d.label,d.count])),sizes)
      assert.ok(fc.every(m=>m.grade&&m.specialty))
      assert.equal(fc.filter(m=>m.initiative).length,22)
      for(const title of ['总监','副总监']){
        const leaders=fc.filter(m=>m.position===title&&m.department==='智能产品部')
        assert.equal(leaders.length,1)
        assert.equal(leaders[0].grade,'部门管理')
        assert.equal(leaders[0].job,'人工智能产品经理')
        const {profile}=await get({employee:leaders[0].id})
        assert.equal(profile.sections[0].tables[0].rows[0].values[0],title)
      }
      assert.equal(new Set(fc.map(m=>m.initiative).filter(Boolean)).size,13)
    }
    assert.ok(fc.every(m=>new Set(m.skills.split('、')).size>=4))
    for(const [department,counts,subject] of [
      ['测试一部',annual?[1,21,10,9,3]:[1,12,6,5,2],'日终重跑'],
      ['测试二部',annual?[1,19,11,9,3]:[1,10,4,5,2],'会员权限'],
    ]){
      const rows=fc.filter(m=>m.department===department)
      const jobs=['测试经理','功能测试工程师','非功能测试工程师','自动化测试工程师','测试环境工程师']
      assert.deepEqual(jobs.map(j=>rows.filter(m=>m.job===j).length),counts)
      const {profile}=await get({path:rows[0].path})
      const [org,staff,ability]=profile.sections
      assert.equal(org.tables.find(t=>t.title==='职责与岗位').rows.length,5)
      assert.equal(org.tables.find(t=>t.title==='直属关系').rows.length,rows.length-1)
      assert.ok(JSON.stringify(org.tables.find(t=>t.title==='送测与验收')).includes(subject))
      assert.doesNotMatch(JSON.stringify(org),/新人|兼岗/)
      assert.match(JSON.stringify(ability),/性能测试/)
      const skills=ability.tables.find(t=>t.title==='技能核对').rows.map(r=>r.values)
      if(annual){
        const [,registered,verified,unverified]=skills.find(r=>r[0]==='稳定性测试')
        assert.equal(registered,counts[2])
        assert.equal(verified+unverified,registered)
      } else assert.deepEqual(skills.find(r=>r[0]==='稳定性测试'),department==='测试一部'?
        ['稳定性测试',6,1,5]:['稳定性测试',4,0,4])
      assert.equal(staff.tables.find(t=>t.title==='在册人员').rows.length,rows.length)
      assert.deepEqual(staff.tables[0].rows.map(t=>t.values[2]),counts)
      const example=rows.find(m=>m.job==='非功能测试工程师')
      assert.match(example.skills,/稳定性测试/)
      const person=(await get({employee:example.id})).profile
      if(person.employeeContext){
        assert.match(JSON.stringify(person.sections[1]),/任职历程/)
        assert.ok(person.sections[1].tables[0].rows.some(r=>r.values[3]===example.job))
        assert.doesNotMatch(JSON.stringify(person.sections[1]),/响应分位|分工与角色/)
      }else assert.match(JSON.stringify(person.sections[1]),/响应分位/)
      assert.match(JSON.stringify(person.sections[2]),/性能测试/)
      assert.doesNotMatch(JSON.stringify(person),/兼岗|市场推广|产品推广|营销/)
    }
    for(const dept of ['交易','结算','业务','数据','金融','办公']){
      const rows=fc.filter(m=>m.department===dept+'产品部')
      for(const job of ['产品经理','高级开发工程师','中级开发工程师','初级开发工程师','配置管理员'])assert.ok(rows.some(m=>m.job===job))
      const [structure,staffing]=(await get({path:rows[0].path})).profile.sections
      assert.equal(structure.tables.find(t=>t.title==='送测与验收').rows.length,1)
      assert.ok(staffing.tables[0].rows.every(r=>r.values[1]-r.values[2]===r.values[3]))
    }
  }
  const dept=root.structure[unit].find(v=>v.label==='智能产品部')
  const query={path:[unit,dept.index],tags:[]}
  const team=await get(query)
  assert.equal(team.profile.count,annual?22:20)
  assert.equal(team.profile.newcomers,annual?12:10)
  assert.deepEqual(team.profile.sections.map(x=>x.title),['组织结构','人员配置','组织能力','工时投入'])
  assert.match(team.profile.headline,annual?/22 人/:/杜旭轩/)
  if (process.env.HR_VERIFY_PLAN==='1'||team.profile.sections[0].tables.some(t=>t.title==='岗位职责')) {
    const [structure,staffing]=team.profile.sections
    const rows=(s,title)=>s.tables.find(t=>t.title===title).rows
    assert.equal(team.profile.insights.team.slots,annual?22:20)
    assert.equal(team.profile.insights.team.vacant,0)
    if(annual){
      assert.equal(root.date,'2026-12-28')
      assert.deepEqual(rows(staffing,'岗位配置').at(-1).values,['合计',20,2,22,22,2,1,21,40])
      const hires=rows(staffing,'本月入职')
      assert.deepEqual(hires.map(r=>r.values.slice(1,3)),[['人工智能产品经理','中级'],['大模型算法工程师','中级']])
      for(const {employee} of hires){
        const latest=await get({employee})
        assert.equal(latest.profile.sections.length,7)
        assert.equal(latest.profile.sections[5].tables.length,0)
        assert.doesNotMatch(JSON.stringify(latest.profile),/产假/)
      }
      assert.equal(rows(structure,'管理分工').length,2)
    }else assert.deepEqual(rows(staffing,'岗位配置').map(r=>r.values.slice(1,3)),[[3,3],[10,10],[5,5],[2,2]])
    assert.equal(rows(structure,'岗位职责').length,4)
    assert.equal(rows(structure,'直属关系').length,annual?21:19)
    assert.equal(rows(structure,'应用分工').length,5)
    assert.equal(rows(staffing,'接续盘点').length,4)
    assert.equal(rows(staffing,'在册人员').length,annual?22:20)
    assert.match(staffing.detail,/萧晗和/)
    assert.match(staffing.detail,/授权评审/)
    if(annual)assert.equal(rows(staffing,'专业分工').length,22)
    else assert.match(team.profile.detail,/授权评审计划在 12 月 15 日/)
    assert.doesNotMatch(JSON.stringify(team.profile),/推广|试岗|寻访|制度问答/)
    assert.doesNotMatch(JSON.stringify(structure),/集团新人|新人分布/)
  } else {
    assert.match(team.profile.detail,/试岗计划在 12 月 15 日/)
  }
  if(!annual) assert.match(team.profile.detail,/授权、档期、原岗交接/)
  if(!annual) assert.equal(team.profile.sections[2].tables[0].rows.filter(r=>r.values.at(-1).startsWith('排期冲突')).length,2)
  assert.match(JSON.stringify(team.profile),/萧晗和/)
  assert.deepEqual((await get({...query,refresh:true})).profile,team.profile)
  const employee=root.directory.find(v=>v.unit==='飞创公司'&&v.name==='萧晗和').id
  const person=await get({employee})
  assert.deepEqual(person.profile.sections.map(x=>x.title),['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度'])
  if(person.profile.employeeContext){
    const [career]=person.profile.sections[1].tables
    assert.equal(career.title,'任职历程')
    assert.equal(career.rows[0].values[2],'智能产品部')
    assert.match(JSON.stringify(person.profile.sections[4]),/年度考核/)
    assert.doesNotMatch(JSON.stringify(person.profile),/专家接手|例行复核|已确认的贡献|分工与角色/)
  }else{
    assert.match(JSON.stringify(person.profile),/专家接手/)
    assert.match(JSON.stringify(person.profile),/独立完成/)
    assert.deepEqual(person.profile.sections[1].tables[0].rows.map(r=>r.values[3]),['专家接手','例行复核'])
    assert.match(JSON.stringify(person.profile.sections[1].tables[1]),/杜旭轩/)
  }
  assert.doesNotMatch(JSON.stringify(person),/仅本人|本人演示|体验回顾V1|情境自述V1/)
  assert.match(person.profile.sections[3].heading,/审慎求证/)
  assert.match(person.profile.sections[3].detail,/归口部门|依赖关系/)
  if (team.profile.sections[0].tables.some(t=>t.title==='岗位职责')) {
    assert.doesNotMatch(JSON.stringify(person.profile),/制度归口|推广|试岗|单位混用|历史费用/)
    if(person.profile.employeeContext)assert.doesNotMatch(JSON.stringify(person.profile.sections[1]),/授权评审/)
    else assert.match(JSON.stringify(person.profile),/授权评审/)
  }
  const feedback=person.profile.sections[6]
  assert.match(feedback.heading,/主动担责/)
  assert.match(feedback.detail,/授权范围/)
  assert.deepEqual(feedback.tables[0].rows[1].values,['主动担责',3,5,'+2'])
  assert.match(feedback.tables[0].source,/E74/)
  assert.doesNotMatch(JSON.stringify(feedback),/匿名|工时|绩效/)
  assert.equal((await post({employee,op:'selfPreview'})).status,400)
  const expert=await get({employee:root.directory.find(v=>v.unit==='飞创公司'&&v.name==='杜旭轩').id})
  assert.match(expert.profile.sections[6].heading,/工作活力/)
  assert.equal((await post({employee:'E11-9999999'})).status,503)
  assert.equal((await post({path:[999]})).status,400)
  assert.equal(await digest(),before)
  await assert.rejects(stat(file+'.wal'),{code:'ENOENT'})
})
