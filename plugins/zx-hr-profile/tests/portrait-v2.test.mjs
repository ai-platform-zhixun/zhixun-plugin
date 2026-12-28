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
  assert.equal(root.directory.length,1532)
  const unit=root.units.findIndex(v=>v.label==='飞创公司')
  assert.equal(root.units[unit].count,402)
  assert.equal(root.structure[unit].length,14)
  const dept=root.structure[unit].find(v=>v.label==='智能产品部')
  const query={path:[unit,dept.index],tags:[]}
  const team=await get(query)
  assert.equal(team.profile.count,20)
  assert.equal(team.profile.newcomers,10)
  assert.deepEqual(team.profile.sections.map(x=>x.title),['组织结构','人员配置','组织能力','工时投入'])
  assert.match(team.profile.headline,/杜旭轩/)
  assert.match(team.profile.detail,/试岗计划在 12 月 15 日/)
  assert.match(team.profile.detail,/授权、档期、原岗交接/)
  assert.equal(team.profile.sections[2].tables[0].rows.filter(r=>r.values.at(-1).startsWith('排期冲突')).length,2)
  assert.match(JSON.stringify(team.profile),/萧晗和/)
  assert.deepEqual((await get({...query,refresh:true})).profile,team.profile)
  const employee=root.directory.find(v=>v.name==='萧晗和').id
  const person=await get({employee})
  assert.deepEqual(person.profile.sections.map(x=>x.title),['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度'])
  assert.match(JSON.stringify(person.profile),/专家接手/)
  assert.match(JSON.stringify(person.profile),/独立完成/)
  assert.deepEqual(person.profile.sections[1].tables[0].rows.map(r=>r.values[3]),['专家接手','例行复核'])
  assert.match(JSON.stringify(person.profile.sections[1].tables[1]),/杜旭轩/)
  assert.equal(person.profile.sections[3].tables.length,0)
  assert.equal(person.profile.sections[6].tables.length,0)
  const self=await get({employee,op:'selfPreview'})
  assert.ok(self.profile.sections[3].tables[0].rows.length)
  assert.ok(self.profile.sections[6].tables[0].rows.length)
  assert.equal((await post({employee:'E11-9999999'})).status,503)
  assert.equal((await post({path:[999]})).status,400)
  assert.equal(await digest(),before)
  await assert.rejects(stat(file+'.wal'),{code:'ENOENT'})
})
