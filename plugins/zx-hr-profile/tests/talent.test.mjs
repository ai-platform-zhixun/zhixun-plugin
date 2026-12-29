import test from 'node:test'
import assert from 'node:assert/strict'
import {talentIndex, findPeople, choosePeople, factsFor, commonPeriod, skillMatrix, comparisonMonths, commonFeedback} from '../src/talent.ts'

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
 assert.deepEqual(skillMatrix(items).filter(s=>s.everyone).map(s=>s.name),['Python'])
})
test('不可见字段和同名待核记录不会被当成筛选事实',()=>{
 const [book]=talentIndex(group,[0,1])
 assert.deepEqual(book.tags,[{kind:'职级',label:'高级'}])
 const [limited]=talentIndex([{...user,jobSkills:'Java'}],[])
 assert.deepEqual(limited.skills,['Java'])
 assert.deepEqual(choosePeople(['a','a','c'],talentIndex(group,[0,0])),['a'])
 assert.deepEqual(choosePeople(['c'],talentIndex([{...archive,record:{...archive.record,review:true}}],[])),[])
 assert.deepEqual(choosePeople(['a','b','c','d','e','a'],talentIndex([...group,{...user,id:'e'}],[])),['a','b','c','d'])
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

test('多人同月比较，跨年保留空档和零值，仅共同月份可用于摘要',()=>{
 const a=new Map([['2026-01',88],['2025-12',0]]),b=new Map([['2025-12',102]]),c=new Map([['2025-12',96]])
 assert.equal(commonPeriod(a,b,c),'2025-12')
 assert.equal(commonPeriod(a,b,c,new Map()),undefined)
 const series=comparisonMonths([a,b,c],6)
 assert.equal(series[0].month,'2025-08')
 assert.deepEqual(series.at(-2).values,[0,102,96])
 assert.deepEqual(series.at(-1).values,[88,undefined,undefined])
 assert.deepEqual(comparisonMonths([new Map(),new Map()],12),[])
})
test('评价只使用同轮的有效源，样本不足、重复或混轮均不得参与',()=>{
 const r=response()
 const rows=[['2026春','沟通','上级',1,5],['2026春','沟通','同事',3,4]]
 r.profile.sections[2].tables.push(table('360 评价',['轮次','能力','来源','人数','组均值'],rows))
 const read=()=>factsFor(r,user,snapshot)
 const f=read()
 assert.deepEqual(commonFeedback([f,f,f]).map(v=>v.manager),[[5,5,5]])
 rows[1][3]=2
 assert.deepEqual(commonFeedback([f,read()]),[])
 rows[1][3]=3
 rows[0][0]=rows[1][0]='2026秋'
 assert.deepEqual(commonFeedback([f,read()]),[])
})
test('保留三年考核、从业和集团年限、申报等级，缺失值不代入',()=>{
 const r=response()
 r.profile.employeeContext={started:'2014-01-01',file:{joined:'2022-05-01'}}
 r.profile.sections[2].tables.push(table('本人申报',['技能','自评'],[['Java','熟悉'],['Python','精通'],['隐藏','精通']]))
 const a=factsFor(r,user,snapshot)
 assert.equal(a.companyYears,'4 年')
 assert.equal(a.annual.get(2025)?.result,'良好')
 assert.equal(a.annual.has(2026),false)
 const matrix=skillMatrix(talentIndex(group,[]),[a,a,a,a])
 assert.equal(matrix.some(d=>d.name==='隐藏'),false)
 assert.equal(matrix.some(d=>d.everyone),false)
 assert.deepEqual(matrix.find(d=>d.name==='Java').cells,['熟悉',undefined,undefined,'熟悉'])
})

test('并排图共用刻度与月份，极值、缺月和零值不会改变某一人坐标轴',async()=>{
 const {workPlot}=await import('../src/talent.ts')
 const series=[new Map([['2026-12',160],['2026-11',120]]),new Map([['2026-12',87],['2026-09',0]])]
 const {months,ticks}=workPlot(series,6)
 assert.equal(ticks[0],0)
 assert.ok(ticks.at(-1)>=160)
 assert.deepEqual(months.at(-2).values,[120,undefined])
 assert.deepEqual(workPlot(series.reverse(),6).ticks,ticks)
})
