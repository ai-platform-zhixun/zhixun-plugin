import { commerce, groupMonth, groupLoad, allocation } from './personnel-rollup.ts'
import type { Reading } from './executive-reading.ts'
import { plain } from './reading-basis.ts'

// The nine selected profiles have approved, period-specific narratives. Keep the
// measurements in the shared reading so home, analysis and evidence agree.
const headlines: Record<string,string[]> = {
  group:['本部近两成到岗未满三年，其中过半是集团老员工','物业有三个岗位待交接，其中一人将在退休前三个月轮岗',
    '16 项被业务部门采纳的调研中，11 项未获奖','商务运营持续高负荷人员占集团的 '+(commerce.sustained*100/groupMonth.sustained).toFixed(1)+'%'],
  dept:['40 岁以下员工占三成，已牵头六项重点工作中的四项','一线补充三人，尚无人能独立接替交易恢复指挥',
    '能独立变更系统的员工增至 11 人，备用线路复测尚未完成','部门饱和度高于同类部门均值，仍有两人月加班超过 30 小时'],
  'staff-mu':['负责核心设备更新，最后两台需同时投用','从跟随导师到独立主持第二批更换',
    '可以独立更换设备，恢复旧系统还要演练','逐台检查的做法已写入最后一批投用方案','设备更新期间仍需承担日常保障'],
  'staff-jia':['新任负责人需要同时协调四个专业组','演练改期后，线路复测和现场值守都要落实',
    '常规变更已有两人能独立操作，应急指挥还需培养','三名骨干首次牵头，两项工作已通过验收','管理和带教已占一半以上工时'],
  'staff-zhou':['首次牵头网关升级，负责整个项目交付','已完成上线验收，还要观察交易高峰表现',
    '能指挥版本切换，性能测试仍需同事配合','升级经验已写入手册，其他人还需实际试用','升级与日常保障叠加，本月投入明显上升'],
  'staff-gao':['兼任演练协调，演练当天有两小时与值守重叠','已从日常值守扩展到业务测试协调',
    '能组织业务验证，系统切换由灾备组负责','补上撤单测试，下一次演练已纳入该项','加班逐月增加，演练当天还缺两小时替班'],
  'staff-li':['负责夜间监测，线路故障需交工程师维修','两次告警均完成判断和交接',
    '能独立巡检，尚未独立恢复过线路','两次交班都明确了后续负责人','夜班占用近三分之二工时，加班未持续增加'],
  'staff-yue':['明年五月退休，交易恢复指挥需要有人接替','线路复测推迟了灾备演练',
    '能够指挥系统切换，两名学员还需练习现场决策','两人都能独立巡检，还没有人独立主持过恢复演练','加班连续增加，年假已两次推迟'],
  'staff-zhang':['入职首月跟班学习，尚未独立值守','模拟巡检已能自行完成，交班还需提醒',
    '环境与日志检查已掌握，异常上报尚未练习','交接表改进建议已用于培训','入职首月以跟岗和培训为主'],
}

export function managementBrief(id:string,index:number,r:Reading){
  const d=r.dimensions[index]
  if(index===2&&r.review)return {title:r.review.title,analysis:plain(d.summary),advice:r.review.next}
  const lead=r.lead.find(p=>p.index===index)
  const title=headlines[id]?.[index]??lead?.title??d.name
  let analysis=plain(d.summary)
  let advice=plain(d.next)
  if(id==='group'){
    if(index===0){
      analysis='本部 372 人中有 66 人现岗未满三年，占 17.7%，所属机构为 2.6%。这 66 人中有 35 人在集团已满三年，另 31 人加入集团未满三年。'
      advice='这 35 人可直接考察能否独立处理新岗位的业务。其余 31 人还需核对带教安排和首次独立办结情况。'
    }
    if(index===1)advice='先在明年 3 月轮岗前安排交接。若等到 6 月退休时再办，原岗位将少三个月现场带教时间。'
    if(index===2){
      analysis='完成的 42 项调研中，8 项获奖，5 项同时被业务部门采纳。另有 11 项虽未获奖，已用于品种研究、交割规则评估或产业服务。'+(d.summary.includes('业务部门采纳')?plain(d.summary.split('业务部门采纳')[0]):'')
      advice='年度成果评审可请使用部门说明这 11 项成果改变了哪些业务决策，再确定推广范围。'
    }
    if(index===3&&lead){
      analysis=groupLoad+'商务运营 '+commerce.sustained+' 人，占集团持续高负荷人数的 '+(100*commerce.sustained/groupMonth.sustained).toFixed(1)+'%，高于其在册人数占比 '+(100*commerce.staff/groupMonth.staff).toFixed(1)+'%。'+plain(lead.text)
      advice='商务运营两次延休的 3 人中，洗车场 2 人、运营部主管 1 人。这两个岗位优先保障休假和同岗替补，暂不据此增加全员编制。'
    }
  }else if(id==='dept'){
    if(index===1)advice='陈岳明年 5 月退休前，优先培养灾备指挥人选，独立巡检记录不足以支持指挥授权。'
    if(index===2){
      analysis='交易系统连续 11 个月无重大故障。'+analysis
      advice='系统运行平稳不能证明人员可相互替代。扩大授权应依据同岗位独立处置记录。'
    }
    if(index===3&&lead){
      analysis=plain(lead.text)+'这两人月加班均超过 30 小时，另一人夜班集中。'+allocation
      advice='优先减轻持续承压人员的兼任负担并保障休息。只有常态职责长期超出可用工时，才考虑增编。'
    }
  }else if(r.employee&&index===0&&r.employee.summary){
    analysis=plain(r.employee.summary)
    advice=plain(d.next)
  }else if(r.employee&&index===3&&r.employee.performance.history){
    analysis=analysis.replace(plain(r.employee.performance.history),plain(r.employee.performance.summary)+' ')
  }
  return {title,analysis,advice}
}
