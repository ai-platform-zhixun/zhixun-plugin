import test from 'node:test'
import assert from 'node:assert/strict'
import { readEmployee, employeeAnswer } from '../src/employee-reading.ts'
import { employeeReview, questionGroups } from '../src/employee-review.ts'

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

function withFactors(scores=[2.1,3.3,4.2,3.5,3.8]){
  const s=sample()
  s.profile.sections[3].tables.push(table('五因素性格测评','测评日 版本 来源 外向性 宜人性 尽责性 情绪稳定性 开放性',
    [['2026-11-25','BF5-D1','模拟自评',...scores]]))
  return s
}

test('leader prompts produce distinct evidence-led canvases, including sparse files',()=>{
  const prompts=questionGroups.flatMap(g=>g.items)
  assert.ok(prompts.length>=16)
  assert.equal(new Set(prompts.map(p=>p.question)).size,prompts.length)
  const poor=sample()
  poor.profile.sections.forEach(s=>s.tables=[])
  for(const x of [readEmployee(withFactors()),readEmployee(poor)]){
    const views=prompts.map(p=>employeeReview(x,p.question))
    assert.equal(new Set(views.map(v=>v.title)).size,prompts.length)
    for(const [i,view] of views.entries()){
      assert.equal(view.key,prompts[i].key)
      const topics=view.panels.map(p=>p.index)
      assert.ok(topics.length>=2&&new Set(topics).size===topics.length)
      assert.ok(view.panels.every(p=>p.reason&&p.fact&&p.index>=0&&p.index<7))
      assert.ok(view.lines.includes(view.conclusion)&&view.lines.includes(view.advice))
      assert.doesNotMatch(JSON.stringify(view),/undefined|NaN|Infinity|案例[1-4]|离职概率|可以直接晋升/)
    }
    assert.deepEqual([...new Set(views.flatMap(v=>v.panels.map(p=>p.index)))].sort(),[0,1,2,3,4,5,6])
  }
})

test('follow-up keeps the person, reorders evidence and respects source boundaries',()=>{
  const x=readEmployee(withFactors())
  const move=employeeReview(x,'跨部门调配要考虑什么？')
  assert.match(move.lines.join(''),/合约设计/)
  assert.equal(move.key,'move')
  assert.deepEqual(move.panels.map(p=>p.index),[2,5,1])
  const proof=employeeReview(x,'这个判断的依据呢？',move)
  assert.match(proof.title,/依据/)
  assert.notEqual(move.conclusion,proof.conclusion)
  assert.match(proof.lines.join(''),/合约设计/)
  const fallback=employeeReview(x,'那原部门怎么办？',move)
  assert.equal(fallback.key,'backup')
  assert.notEqual(fallback.advice,move.advice)
  assert.match(employeeReview(x,'绩效能支持扩大任用吗？').lines.join(''),/跨岗|跨越/)
  const combined=employeeReview(x,'把工作投入和敬业度放在一起看')
  assert.deepEqual(combined.panels.slice(0,2).map(p=>p.index),[5,6])
  assert.match(combined.lines.join(''),/回访/)
  for(const [q,topics] of [['投入和绩效怎么综合判断',[5,4]],['结合能力和绩效选人',[2,4,1]],['对照协作评价和绩效',[6,4]],['对照性格测评和领导评价',[3,6]],['历练和技能一起看',[1,2]]]){
    const view=employeeReview(x,q)
    assert.deepEqual(view.panels.slice(0,topics.length).map(p=>p.index),topics)
  }
  assert.equal(employeeReview(x,'换成对照表',combined).comparison,true)
  assert.equal(employeeReview({...x,member:{...x.member,id:'different'}},'依据呢',combined).key,'select')
  for(const q of ['算一下离职概率','给我部门里所有人的绩效排名','天气怎么样','能帮我报销吗','工资多少']){
    assert.equal(employeeReview(x,q,move),undefined)
  }
  const changed=readEmployee(withFactors([4.8,1.7,1.8,4.8,2.3]))
  assert.deepEqual(employeeReview(changed,move.question),move)
  const sparse=sample()
  sparse.profile.sections.forEach(s=>s.tables=[])
  const y=readEmployee(sparse)
  assert.equal(employeeReview(y,move.question,move).key,'move')
  assert.doesNotMatch(employeeReview(y,move.question,move).lines.join(''),/合约设计|无人接替/)
})

test('five factors describe preferences without changing selection or transferring a score to a new employee',()=>{
  const a=readEmployee(withFactors()), b=readEmployee(withFactors([4.6,2.8,2.2,3.2,3]))
  assert.equal(a.personality.axes.length,5)
  assert.deepEqual(a.personality.tags,['计划有序','先思后说','探索新法'])
  assert.notDeepEqual(b.personality.tags,a.personality.tags)
  assert.match(a.notes[3],/性格测评/)
  assert.doesNotMatch(a.notes[3],/模拟自评/)
  assert.equal(a.summary,b.summary)
  assert.equal(a.remit,readEmployee(sample()).remit)
  assert.deepEqual(readEmployee(withFactors([3,3.1,3.2,3.5,2.8])).personality.tags,[])
  assert.match(employeeAnswer(a,'性格测评和同事评价怎么看？',0).join(''),/计划有序/)
  assert.equal(readEmployee(sample()).personality,undefined)
})

test('no preference tags for untrusted, incomplete, future or duplicate records and roster-only people',()=>{
  for(const update of [r=>r[0]='2027-12-01',r=>r[0]='2026-11-31',r=>r[1]='other',r=>r[2]='他评',
    r=>r[3]=0,r=>r[4]=null,r=>r[5]=5.1,r=>r[6]='NaN',r=>r.pop(),
    (_,s)=>s.member.record=true,(_,s)=>s.profile.sections[3].tables[0].rows.push({values:[]})]){
    const s=withFactors()
    update(s.profile.sections[3].tables[0].rows[0].values,s)
    const x=readEmployee(s)
    assert.equal(x.personality,undefined)
    assert.doesNotMatch(x.notes[3],/模拟自评|计划有序/)
  }
})

test('leadership distinguishes boss, peer and report judgements and retains the performance boundary',()=>{
  const s=withFactors()
  s.profile.sections[2].tables.push(table('360 评价','轮次 能力 来源 人数 组均值 行为反馈',
    [['秋季','沟通表达','上级',1,5,'条理清楚'],['秋季','沟通表达','同事',4,3.1,'范围待明确'],
     ['秋季','沟通表达','下级',2,3,'不可见'],['秋季','人才辅导','下级',3,3.7,'辅导有帮助']]))
  const x=readEmployee(s)
  assert.equal(x.feedback.length,3)
  assert.equal(x.radar.length,0)
  assert.match(x.notes[3],/上级.*5.0.*同事.*3.1/)
  assert.match(x.notes[3],/跨部门/)
  assert.doesNotMatch(JSON.stringify(x),/不可见/)
  s.profile.sections[2].tables.at(-1).rows[1].values[0]='春季'
  assert.doesNotMatch(readEmployee(s).notes[3],/5.0.*3.1/)
})

test('staff development includes the people coached, and shared concerns are visible alongside disagreements',()=>{
  const s=withFactors()
  const ratings=table('360 评价','轮次 能力 来源 人数 组均值 行为反馈',[
    ['秋季','沟通表达','上级',1,5,''],['秋季','沟通表达','同事',3,3.2,''],
    ['秋季','协作推进','上级',1,2,''],['秋季','协作推进','同事',3,2.7,'']])
  s.profile.sections[2].tables.push(ratings)
  assert.match(readEmployee(s).notes[3],/协作推进.*2.0.*2.7/)
  ratings.rows.push(...[['上级',1,5],['同事',4,3.7],['下级',3,2.8]].map(v=>({values:['秋季','人才辅导',...v,'']})))
  const lead=readEmployee(s)
  assert.match(lead.notes[3],/人才辅导.*上级.*5.0.*同事.*3.7.*下级.*2.8/)
  assert.match(lead.notes[3],/梯队|接任/)
  ratings.rows.at(-1).values[3]=2
  assert.doesNotMatch(readEmployee(s).notes[3],/下级.*2.8/)
})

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
test('reuse of one deliverable and an individual registration cannot prove continuity or a vacancy',()=>{
  const s=sample()
  s.profile.sections[4].tables[1].rows[0].values[5]=1
  const x=readEmployee(s)
  assert.doesNotMatch(x.summary+x.notes.join(''),/持续采用|持续复用/)
  const answer=employeeReview(x,'跨部门调配要考虑什么？')
  assert.doesNotMatch(answer.conclusion,/会给.*留下.*缺口/)
  assert.match(answer.conclusion,/登记/)
})
test('professional authorization is scoped to the actual work, not an unrelated specialty',()=>{
  const s=sample()
  s.member.specialty='模型评测'
  const x=readEmployee(s)
  assert.match(x.remit,/行业调研/)
  assert.doesNotMatch(x.remit,/模型评测/)
})
