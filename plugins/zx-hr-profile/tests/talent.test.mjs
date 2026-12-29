import test from 'node:test'
import assert from 'node:assert/strict'
import {talentIndex, findPeople, choosePair, factsFor, commonPeriod, splitSkills} from '../src/talent.ts'

const user={id:'a',name:'同名',path:[0,0],unit:'部门所属单位',department:'一部',job:'开发岗',skills:'Java、Python、Java',currentSkills:'Java',specialty:'前端',grade:'初级'}
const other={...user,id:'b',skills:'JavaScript、Python',currentSkills:'Python',grade:'中级'}
const archive={...user,id:'c',path:[0,1],job:'',department:'二部',record:{number:'A',grade:'高级',review:false}}
const group=[user,other,archive,{...user,id:'d',path:[1,0]}]
test('标签在当前组织路径内精确匹配，姓名不能合并同名员工',()=>{
 const items=talentIndex(group,[0,0])
 assert.equal(items.length,2)
 assert.deepEqual(items[0].tags.filter(t=>t.kind==='登记技能').map(t=>t.label),['Java','Python'])
 const java={kind:'登记技能',label:'Java'}, grade={kind:'职级',label:'中级'}
 assert.deepEqual(findPeople(items,' 同 名 ',[java],false).map(t=>t.member.id),['a'])
 assert.deepEqual(findPeople(items,'',[java,grade],false),[])
 assert.equal(findPeople(items,'',[java,grade],true).length,2)
 assert.equal(findPeople(items,'PYTHON',[],false).length,2)
 assert.deepEqual(splitSkills(items[0],items[1]),{both:['Python'],left:['Java'],right:['JavaScript']})
})
test('不可见字段和同名待核记录不会被当成筛选事实',()=>{
 const [book]=talentIndex(group,[0,1])
 assert.deepEqual(book.tags,[{kind:'职级',label:'高级'}])
 const [limited]=talentIndex([{...user,jobSkills:'Java'}],[])
 assert.deepEqual(limited.skills,['Java'])
 assert.deepEqual(choosePair(['a','a','c'],talentIndex(group,[0,0])),['a'])
 assert.deepEqual(choosePair(['c'],talentIndex([{...archive,record:{...archive.record,review:true}}],[])),[])
 assert.deepEqual(choosePair(['a','b','c'],talentIndex(group,[])),['a','b'])
})
const table=(title,columns,rows)=>({title,columns,rows:rows.map(values=>({values}))})
const snapshot={revision:'v1',date:'2026-12-28'}
function response(){
 const sections=['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度'].map(title=>({title,tables:[]}))
 sections[4].tables.push(table('年度考核',['年度','结果','发布日','口径'],[[2025,'良好','2026-02-01','年度考核V1'],[2026,'优秀','2027-01-08','年度考核V1']]))
 sections[5].tables.push(table('每月投入',['月份','核实小时','净应出勤'],[['2026-11','156','160'],['2026-10','0','150'],['2026-09','12','0'],['2027-01','99','100']]))
 return {...snapshot,model:'2.0',profile:{title:'同名',sections}}
}
test('只比较已发布年度和双方都有有效工时的月份，零工时与缺失分开',()=>{
 const a=factsFor(response(),user,snapshot)
 assert.equal(a.performance?.result,'良好')
 assert.equal(a.hours.get('2026-11'),97.5)
 assert.equal(a.hours.get('2026-10'),0)
 assert.equal(a.hours.has('2026-09'),false)
 assert.equal(a.hours.has('2027-01'),false)
 assert.equal(commonPeriod(a.hours,new Map([['2026-10',40]])),'2026-10')
 assert.equal(commonPeriod(a.hours,new Map()),undefined)
})
test('日期、快照、人员或档案类型不一致时拒绝对比',()=>{
 for(const delta of [{date:'2026-01-01'},{revision:'old'},{model:'1.0'},{profile:{...response().profile,title:'他人'}}])
  assert.throws(()=>factsFor({...response(),...delta},user,snapshot))
 assert.throws(()=>factsFor(response(),archive,snapshot))
})
