import test from 'node:test'
import assert from 'node:assert/strict'
import { readEmployee, employeeAnswer } from '../src/employee-reading.ts'

const table=(title,cols,values)=>({title,columns:cols.split(' '),rows:values.map(values=>({values}))})
function sample(){
  const directory=Array.from({length:5},(_,i)=>({id:String(i),name:'案例'+i,job:'研究岗',department:'研究室',unit:'甲公司',
    family:'研究',path:[0,1],currentSkills:i?'行业调研':'行业调研、合约设计',skills:'行业调研、合约设计'}))
  const catalog=['合约设计','行业调研'].map(k=>['研究','研究岗',k,'必需'])
  const sections=['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度'].map(title=>({title,tables:[],metrics:[],bars:[]}))
  sections[0].tables.push(table('岗位与职责','岗位 部门 关系 生效日 止日 份额（%）',[
    ['研究岗','研究室','主岗','2025-07-01',null,100],['业务岗','市场部','主岗','2021-01-01','2025-06-30',100]]))
  sections[2].tables.push(table('本人申报','类别 领域 技能 自评 使用月数 最近使用 应用场景 申报日',[
    ['专业','研究','行业调研','精通',18,'2026-11','调研'],['专业','研究','合约设计','熟练',8,'2026-11','条款'],
    ['通用','管理','预算','熟练',3,'2020-01','旧岗位']]))
  sections[4].tables.push(table('年度考核','年度 结果 发布日 口径',[[2025,'优秀','2026-02-01','年度'],[2024,'合格','2025-01-01','年度']]),
    table('已确认的贡献','验收日 成果 贡献类型 本人工作 验收 复用部门 任务角色 任职阶段 任务能力',[
      ['2026-11-30','研究报告','主笔','设计条款','通过',0,'牵头','现岗','行业调研']]))
  return {profile:{title:'案例0',sections,metrics:[]},member:directory[0],directory,catalog,when:'2026-12-28'}
}

test('selection weighs role evidence and cost to the home team, never converts self reports into availability',()=>{
  const s=sample(), x=readEmployee(s)
  assert.equal(x.coverage.total,5)
  assert.equal(x.coverage.distinct.name,'合约设计')
  assert.deepEqual(x.counts,[1,2,0,0])
  assert.match(x.summary,/合约设计/)
  assert.match(x.summary,/5 人/)
  assert.match(x.summary,/留岗|保留|调出|调配/)
  assert.doesNotMatch(x.summary,/仅有他能|唯一胜任|直接调任|预算|沟通|制定清单|晋升/)
  assert.equal(x.annual[0].period,'跨岗年度')
  assert.equal(x.annual[1].period,'原岗')
  assert.ok(employeeAnswer(x,'跨部门调配要考虑什么？',0).join('').includes('合约设计'))
})
test('incomplete, duplicate and cross-unit peers cannot create a concentration finding',()=>{
  for (const change of [s=>delete s.directory[2].currentSkills,s=>s.directory[1].id='0',s=>s.directory[1].unit='乙公司',
    s=>s.directory[1].currentSkills+='、合约设计',s=>s.catalog=[],s=>s.directory[0].currentSkills='行业调研']){
    const s=sample()
    change(s)
    const result=readEmployee(s)
    assert.ok(!result.coverage?.distinct)
    assert.doesNotMatch(result.summary,/仅.*登记|只有|唯一/)
  }
})
test('legacy labels, missing values and small feedback groups keep honest gaps',()=>{
  const s=sample(), t=s.profile.sections
  t[2].tables=[table('本人申报','能力 自评 月数 最近使用 应用场景',[['组织协调','熟悉',4,'2025-10','专项']]),
    table('360 评价','轮次 能力 来源 人数 组均值 行为反馈',[['秋季','沟通','同事',2,5,'不可展示'],['秋季','沟通','上级',1,4,'事实']])]
  t[4].tables=[]
  t[5].tables=[table('每月投入','月份 核实小时 净应出勤 已含加班 投入比例 覆盖人数',[['2026-01','10','0','0','—',1]])]
  const x=readEmployee(s)
  assert.equal(x.skills[0].name,'组织协调')
  assert.equal(x.hours[0].rate,null)
  assert.equal(x.feedback.length,1)
  assert.equal(x.radar.length,0)
  assert.doesNotMatch(x.summary+x.notes.join(''),/不可展示|无处分|绩效较差|可以独立|NaN|Infinity/)
})
test('radar uses the same round, dimensions and scale only, with a textual fallback',()=>{
  const s=sample()
  const ratings=table('360 评价','轮次 能力 来源 人数 组均值 行为反馈',
    ['协作','研究','沟通','交付'].flatMap(k=>[['春季',k,'上级',1,'4.0',''],['春季',k,'同事',3,3.5,'']]))
  s.profile.sections[2].tables.push(ratings)
  assert.equal(readEmployee(s).radar.length,4)
  ratings.rows[1].values[4]=7
  assert.equal(readEmployee(s).radar.length,0)
  ratings.rows[1].values[4]=4
  ratings.rows[1].values[0]='秋季'
  assert.equal(readEmployee(s).radar.length,0)
})
test('no current contribution means search lead only, including transfers or unchanged grades',()=>{
  const s=sample()
  s.profile.sections[4].tables[1].rows[0].values[7]='原岗'
  const x=readEmployee(s)
  assert.equal(x.current.length,0)
  assert.doesNotMatch(x.summary,/胜任|已牵头|当前牵头|可直接|现岗交付/)
  assert.match(x.summary,/经历|登记|过往|原岗/)
})
test('only repeated, confirmed leadership feeds an internal development discussion',()=>{
  const s=sample()
  for(const [i,p] of s.directory.entries())p.grade=i===1?'中级':'初级'
  const t=s.profile.sections[4].tables[1]
  t.columns.push('履职结论')
  t.rows[0].values.push('独立完成')
  t.rows.push({values:[...t.rows[0].values]})
  assert.doesNotMatch(readEmployee(s).notes[0],/梯队/)
  t.rows[1].values[0]='2026-05-31'
  t.rows[1].values[1]='第一次报告'
  const x=readEmployee(s)
  assert.match(x.notes[0],/中级有 1 人/)
  assert.match(x.notes[0],/培养考察/)
  assert.doesNotMatch(x.summary+x.notes.join(''),/晋升|提拔|可替代|无人胜任/)
  t.rows[0].values[9]='他人接手'
  assert.doesNotMatch(readEmployee(s).notes[0],/梯队/)
})
test('only classified awards count and a partial work breakdown cannot support an allocation finding',()=>{
  const s=sample()
  s.profile.sections[4].tables.push(table('荣誉与创新','名称 类型',[['建议','改进提案'],['标准','标准'],['优秀','表彰']]))
  const effort=s.profile.sections[5]
  effort.tables.push(table('每月投入','月份 核实小时 净应出勤 已含加班 投入比例 覆盖人数',[['2026-01',180,160,20,'112.5%',1]]))
  effort.bars=[['管理协调',159]]
  const x=readEmployee(s)
  assert.equal(x.uses.length,0)
  assert.equal(x.awards.length,1)
  assert.equal(x.latest.rate,112.5)
  assert.doesNotMatch(x.finding,/管理协调/)
})
