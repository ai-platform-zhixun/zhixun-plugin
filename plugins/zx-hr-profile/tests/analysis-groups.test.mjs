import test from 'node:test'
import assert from 'node:assert/strict'
import { analysisGroups } from '../src/analysis-groups.ts'
import { exampleReading, examples } from '../src/executive-reading.ts'
import { topicPage } from '../src/dimension-topics.ts'

test('保留业务图组原序和联动对象，工时、分布、出差与休假各就近解释',()=>{
  const native=['工时与作息','同级组织比较','新增工时与人员分布','未知图组','出差与休假','哪些日期更需要安排现场接手'].map((name,i)=>({name,count:i+1}))
  const {topics}=topicPage('group',3,exampleReading('group'))
  const {groups,remaining}=analysisGroups(topics,native)
  assert.deepEqual(groups.map(g=>g.panel),native)
  assert.ok(groups.every(({panel},i)=>panel===native[i]))
  assert.deepEqual(groups.map(g=>g.findings.map(t=>t.name)),[
    ['饱和度与变化'],[],['持续负荷与轮休'],[],['出差目的与变化'],['休假与替班'],
  ])
  assert.deepEqual(remaining,[])
  assert.deepEqual(analysisGroups(topics,[]),{groups:[],remaining:topics})
})

test('九个对象四十三个维度入口的判断均匹配对应业务图组，部分数据未返回时也不丢失',()=>{
  const zones={"org":[["组织网络","人员分布","分管范围与部门组织网络","管理人数与规模变化","岗位与资历","教育背景","年龄与人员构成"],["人员结构","到岗与异动","各部门状态与岗位层次","人员背景","专业与地域","部门间的差异","部门人才结构","轮岗与退休计划"],["资格与测评","培训之后与团队表现","培训与项目参与","学习覆盖与工作实践","年度表现","任务与研究成果"],["工时与作息","同级组织比较","近三年变化 · 总量与强度","年度累计与同期对比","年度累计与月度变化","部门比较","新增工时与人员分布","部门投入分布","出差与休假","哪些日期更需要安排现场接手","年度出勤与差旅"]],
    "employee":[["身份与任职年限","教育与计划","工作节点","任职时间与汇报关系","近期发展与关怀"],["主要转折","岗位变动与经历","毕业后至入职前","任职轨迹","2020-03 转岗前后","近三年重点经历","近三年项目"],["资格记录","课程与任务时间对照","三年课程表","学习与工作经历","学习重心与进阶","测评记录"],["近期表现","考核与奖惩","历年考核","本年研究项目","个人参与和集体成果","工作成果"],["工时与打卡","近三年变化 · 总量与强度","年度累计与同期对比","月度明细","出勤与时间分配","差旅与休假"]]}
  let count=0
  for(const {id} of examples){
    const r=exampleReading(id)
    for(const i of r.dimensions.keys()){
      const {topics}=topicPage(id,i,r)
      const panels=zones[id.startsWith('staff-')?'employee':'org'][i].map(name=>({name}))
      const {groups,remaining}=analysisGroups(topics,panels)
      assert.deepEqual(remaining,[],id+' / '+i)
      assert.deepEqual(groups.flatMap(g=>g.findings.map(t=>t.name)).sort(),topics.map(t=>t.name).sort())
      const partial=analysisGroups(topics,panels.slice(0,1))
      assert.deepEqual([...partial.groups[0].findings,...partial.remaining].map(t=>t.name).sort(),topics.map(t=>t.name).sort())
      count++
    }
  }
  assert.equal(count,43)
})
