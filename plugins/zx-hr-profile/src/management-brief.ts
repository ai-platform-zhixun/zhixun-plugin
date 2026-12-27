import type { Reading } from './executive-reading.ts'
import { plain } from './reading-basis.ts'

// The nine selected profiles have approved, period-specific narratives. Keep the
// measurements in the shared reading so home, analysis and evidence agree.
const headlines: Record<string,string[]> = {
  group:['业务和技术人员接近八成，技术力量过半在飞创','空编集中在本部和飞创，物业有三个岗位急需接替人',
    '到期工作还有两项未验收，持续优秀的员工有 51 人','商务运营负荷最高，已有三人两次推迟年假'],
  dept:['年轻骨干已牵头四项重点工作，三项通过验收','一线补充了三人，灾备指挥仍需落实接替人',
    '能独立变更系统的员工增至 11 人，备用线路复测尚未完成','运行保障占工时过半，2 人加班多、1 人夜班集中'],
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
    if(index===0)advice='跨单位安排技术支援时，先确认飞创可调配的专业人员及其项目交付日期。'
    if(index===2){
      analysis='38 项到期工作已验收 36 项。'+analysis
      advice='12 月先看本部通信线路复测和研究中心产区补访能否按新日期完成。'
    }
    if(index===3&&lead)analysis=plain(lead.text)+analysis
  }else if(id==='dept'){
    if(index===1)advice='陈岳明年 5 月退休前，安排两名学员分别主持一次模拟恢复，确认谁能独立指挥。'
    if(index===2){
      analysis='交易系统连续 11 个月无重大故障。'+analysis
      advice='12 月 4 日前确认备用线路复测结果，再决定能否按 6 日的安排演练。'
    }
    if(index===3&&lead){
      analysis=plain(lead.text)+'这两人月加班均超过 30 小时，另一人夜班集中。运行保障占比从 44.5% 升至 52%，项目投入减少 160.5 小时。'
      advice='给连续加班的 2 人分担部分任务，给夜班集中的 1 人拉开轮班间隔。2 名推迟休假的员工，需重新排定日期。'
    }
  }else if(r.employee&&index===3&&r.employee.performance.history){
    analysis=analysis.replace(plain(r.employee.performance.history),plain(r.employee.performance.summary)+' ')
  }
  return {title,analysis,advice}
}
