import type {EmployeeReading} from './employee-reading'
import {questionGroups,resolveQuestion,type Decision} from './employee-questions.ts'
export {questionGroups}

type Topic=0|1|2|3|4|5|6
type Panel={index:Topic;fact:string;reason:string}
export type EmployeeReview={
  owner:string;key:Decision['key'];title:string;question:string;conclusion:string;advice:string
  panels:Panel[];lines:string[];comparison:boolean
}
const panel=(index:Topic,fact:string,reason:string):Panel=>({index,fact,reason})

// A panel's fact is also the anchor above the chart. It must be traceable on the same employee.
function evidence(x:EmployeeReading){
  const {member:m,home,previous,coverage:c,featured:f,latest:l,coaching}=x
  const rare=c?.distinct,lead=x.leads.length>0
  const applied=x.skills.filter(s=>s.active)
  const verified=[...new Set(x.current.map(r=>r.任务能力).filter(a=>a&&applied.some(s=>s.name===a)))]
  const last=x.annual[0],award=x.awards[0]
  const job=panel(0,home?(previous?home.生效日.slice(0,7)+' 从'+previous.岗位+'转入'+m.job:home.生效日+' 起任'+m.job):'暂无现任主岗信息',
    previous?'两段岗位经历可为跨岗考察提供线索。能否衔接两方，还要看调入后承担的责任。':x.notes[0])
  const output=panel(1,!f?'缺少可归属现岗的验收记录':x.repeated?'独立牵头的“'+f.任务能力+'”已通过 '+x.times+' 次验收':
    '现岗'+(lead?'牵头':'参与')+'《'+f.成果+'》通过验收',!f?x.notes[1]:
    '《'+f.成果+'》已通过验收。'+(f.本人工作?'本人工作为'+f.本人工作.replace(/。$/,'')+'。':'')+
    (x.repeated?'多次交付支持继续承担同类责任，扩大专业范围仍需相应实绩。':lead?'已有牵头经历，仍需区分单次交付和持续独立负责。':'有可核实的个人贡献，尚缺最终负责的记录。'))
  const skill=panel(2,rare?'同岗 '+c!.total+' 人中仅本人登记使用“'+rare.name+'”':
    c?.entries[0]?'“'+c.entries[0].name+'”有 '+c.entries[0].number+' 名同岗人员登记使用':
      applied.length?'现岗使用 '+applied.length+' 项，同岗数据不足':'暂无现岗使用登记',
    rare?'登记集中提示原岗可能有接续压力。先核实其他人能否独立交付，避免把一人登记理解成只有一人胜任。':x.notes[2])
  const match=panel(2,verified.length?'“'+verified.slice(0,2).join('”“')+'”有现岗验收记录':'未找到登记与现岗验收同名的能力',
    verified.length?'本人登记、现岗使用、验收任务三处均出现“'+verified.join('”“')+'”。是否能独立负责，还要区分本人在各项成果中的角色。':
    '能力名称可能有差异，不能据此否定其经验。仅有本人登记的能力暂不计入可独立履职的储备。')
  const traits=panel(3,x.personality?.brief||'暂无同版性格测评',x.notes[3])
  const rating=panel(6,x.concern?'协作推进获上级 '+x.concern.manager+' 分、同事 '+x.concern.peer+' 分':x.gap?'“'+x.gap.name+'”各方评分相差 '+x.gap.spread+' 分':
    x.rating.replace(/。$/,''),x.rating||x.notes[6])
  const mentor=panel(6,coaching?.report==null?'缺少可对照的下级辅导评价':
    '人才辅导获上级 '+coaching.manager+' 分、同事 '+coaching.peer+' 分、下级 '+coaching.report+' 分',
    '被辅导者的反馈能补足上级视角。是否形成梯队，还要看被培养者能否接手关键职责。')
  const grade=panel(4,last?last.year+' 年考核为“'+last.result+'” · '+last.period:'缺少已发布年度绩效',x.notes[4])
  const honor=panel(4,award?'获《'+award.名称+'》'+(award.角色?'，角色为'+award.角色:''):'未见可核对的表彰奖励记录',
    '集体荣誉只有与本人承担的工作相互印证，才支持个人评议。处分资料未接入，不能判断有无处分。')
  const work=x.overview.work
  const load=work?panel(5,(work.rate==null?'饱和度无可比基数':'饱和度 '+work.rate+'%')+
    (x.cards.checkout?'，现场平均下班时间 '+x.cards.checkout:'')+
    '，休假 '+work.leave+' 天'+(x.cards.vacation!=null?'（含年假 '+x.cards.vacation+' 天）':'')+'，出差 '+work.trips+' 次共 '+work.days+' 天',x.notes[5]):panel(5,l?.rate==null?'缺少可比的核实工时':x.atypical?x.month+' '+l.total+' 小时中管理协调占 '+x.uses[0][1]+' 小时':
    x.month+'饱和度 '+l.rate+'%'+(x.uses[0]?'，'+x.uses[0][0]+'占 '+x.uses[0][1]+' 小时':''),x.finding)
  const engagement=x.cards.engagement
  const voice=engagement?panel(6,'敬业度 '+engagement.score.toFixed(2)+' 分，360° 评价 '+engagement.peer.toFixed(2)+' 分，领导评价 '+engagement.leader.toFixed(2)+' 分',
    '同轮两方评价各占一半。'+x.notes[6]):panel(6,x.signal||(!x.pulse.length?'缺少具名回访':x.pulse.some(p=>p.before!=null)?'可比回访项目持平':'仅有一期回访'),x.notes[6])
  const used=x.current.find(r=>Number(r.复用部门)>0)
  const reuse=panel(1,used?'《'+used.成果+'》已被其他部门采用':'未见现岗成果被其他部门采用的记录',
    used?'已有成果可以共享。推广前仍需分清接收部门能独立使用的部分和依赖本人持续支持的部分。':'现岗交付和跨部门采用是两项不同的成绩。缺少后者时，不宜预先估计推广收益。')
  if(x.isExecutive){
    const career=panel(1,x.direction.replace(/。$/,''),x.notes[1])
    const focus=x.overview.top.slice(0,2).map(s=>s.level+s.name).join('、')
    const registered=panel(2,focus||'暂无技能登记',x.notes[2])
    const perf=panel(4,x.performance.summary.replace(/。$/,''),x.notes[4])
    return {traits,job,output:career,skill:rare?skill:registered,match:registered,rating,mentor,grade:perf,honor,load,voice,reuse:career,verified:[]}
  }
  return {traits,job,output,skill,match,rating,mentor,grade,honor,load,voice,reuse,verified}
}

function decide(x:EmployeeReading,key:Decision['key']){
  const {traits,job,output,skill,match,rating,mentor,grade,honor,load,voice,reuse,verified}=evidence(x)
  const {coverage:c,member:m,featured:f,latest:l}=x
  const rare=c?.distinct,lead=!!x.leads.length,high=l?.rate!=null&&l.rate>100
  const annual=x.annual[0],down=x.pulse.filter(r=>r.before!=null&&r.after!<r.before)
  const scope=lead?'已有专业牵头实绩，跨部门统筹还需单独考察。':
    f?'现有实绩支持承担专业分工，尚不足以授予跨部门统筹责任。':'尚缺现岗统筹经历，暂不扩大到跨部门统筹。'
  const share=x.reuse?'优先推广已被其他部门采用的成果，暂不以人员调动作为推广前提。':
    '跨部门推广的效果还没有得到验证，不宜据此安排长期调动。'
  const handover=rare?'优先核实谁能独立承接“'+rare.name+'”，再决定是否释放原岗。':
    '先确认原部门保留哪些职责、谁有独立履职记录，再决定调动范围。'
  const coaching='考察后备人选能否独立接任关键职责，再决定是否扩大其带队范围。'
  const feedback=x.concern?'两方都对协作推进有保留。建议暂不扩大跨部门决策权，后续以实际协作成效作为授权依据。':
    x.gap?'对“'+x.gap.name+'”的评价有分歧，建议结合合作方对共同决策和交付的评价再授权。':
      '如需统筹多方，应先有合作部门认可的共同决策和交付结果。'
  const result=(conclusion:string,advice:string,...panels:Panel[])=>({conclusion,advice,panels})
  const p=x.performance,g=p.grid,area=x.overview.area
  if(x.isExecutive){
    const development=g?.note||p.advice
    const base=x.overview.top[0]?.name
    const skills=base?'本人登记的'+base+'可用于'+area+'。':x.direction
    switch(key){
      case 'scope':return result('专业分工可优先考虑'+area+'。'+(x.gap?'协作评价存在分歧，跨部门统筹仍需考察。':'任职跨度与跨部门决策能力还须分别判断。'),feedback,output,rating,match)
      case 'career':return result(skills+(x.coaching?.report==null?'专业方向的依据更充分，管理后备还缺带队反馈。':'已有下级反馈，管理培养还要看团队中能否形成接替人选。'),coaching,output,mentor,grade)
      case 'share':return result('跨部门共享可从'+area+'的经验入手。'+(rare?'原部门这项技能登记集中，调出会增加接续压力。':'先判断接收部门是否有相应专业基础。'),
        '优先培养接收部门的专业骨干。若长期需求足以形成一个岗位，再统筹编制和人员流动。',output,skill,load)
      case 'rotate':return result(x.previous?x.direction+'有条件参与两类业务的衔接。':'现有履历以'+area+'为主，跨岗价值还需结合拟任方向判断。',
        '优先考虑同时需要两段专业经验的岗位，轮岗前先确认本人发展意愿。',job,output,voice)
      case 'pipeline':return result('当前职级为'+(m.grade||'未登记')+'。'+p.summary,
        '补强'+area+'梯队时，'+(p.streak>=2?'可优先讨论内部培养。':'宜结合人才储备的层次和岗位缺口决定培养路径。')+development,job,grade,match)
      case 'proof':{
        const fit=x.matchedSkills
        const covered=!fit.required?'':fit.missing.length?'岗位必需的'+fit.missing.join('、')+'尚未登记。':
          '岗位所需的 '+fit.required+' 项技能均已登记'+(fit.extra?'，另有 '+fit.extra+' 项优先技能':'')+'。'
        return result(skills+covered+p.summary,fit.missing.length?'先核实未登记技能的实际使用经历，再判断培养重点。':development,match,output,grade)
      }
      case 'sustain':{
        const pressure=x.loadSignal.high?'最近三个月饱和度均超过 105%，现有负荷已持续偏高。':
          x.overview.work?.rate==null?'尚无完整的出勤周期。':x.overview.work.rate>100?'本年投入已超过净应出勤。':'本年平均饱和度未超过 100%。'
        const e=x.cards.engagement
        const support=e?Math.abs(e.leader-e.peer)>=.8?'两方评价差距较大，建议分别了解具体协作情境。':
          '领导与其他评价者的评分相差 '+Math.abs(e.leader-e.peer).toFixed(2)+' 分。':'缺少同轮双来源评价，暂不判断敬业度。'
        return result(pressure+support,x.loadSignal.high?'建议先明确部门必须保留的职责，配置轮替人选，再讨论新增长期任务。':
          '结合岗位接续和本人发展意愿评估长期安排。不能用下班时间或休假天数推断敬业度。',load,voice,output)
      }
      case 'succession':return result('关键岗位接任要同时考虑专业跨度和人才接续。'+p.summary,
        '建议将目标岗位需要的业务决策、人员培养经验与现有履历逐项比较。',output,grade,mentor)
      case 'award':return result(x.awards.length?'个人评优宜结合历年表现和获奖范围。':'现有资料没有个人表彰记录。'+p.summary,
        '年度绩效与荣誉分别评议，团队奖项需区分个人和集体的贡献。',honor,job,output)
      case 'performance':{
        const compared=p.team&&p.company?p.year+' 年，同标准参评者中，现部门 '+p.team.count+' 人有 '+p.team.grades[0]+' 人优秀，公司 '+p.company.count+' 人有 '+p.company.grades[0]+' 人优秀。':''
        return result((p.streak===3?'符合连续三年优秀的持续高绩效标准。':'')+p.summary+compared,p.advice,grade,job,match)
      }
      case 'repeat':return result(g?p.year+' 年度人才盘点演示中，绩效'+g.performance+'、潜力'+g.potential+'。'+p.summary:p.missing+p.summary,
        g?g.note+'潜力来自独立盘点，任用仍需结合岗位要求和个人意愿。':p.advice,grade,output,voice)
    }
  }
  switch(key){
    case 'scope':return result(scope,feedback,output,rating,match)
    case 'select':if(x.isExecutive&&!x.overview.comparisons.length&&!x.overview.ratings.length)return result(x.brief,p.advice,match,grade,load)
    if(x.overview.comparisons.length||x.overview.ratings.length){
      const {comparisons,ratings}=x.overview
      const ref=(v:string|number|null)=>v??'样本少'
      const top=comparisons[0]
      const item=ratings.slice().sort((a,b)=>Math.abs(b.own-(b.company.value??b.own))-Math.abs(a.own-(a.company.value??a.own)))[0]
      const registered=top?panel(2,top.name+'本人登记为'+top.level+'，部门中位档为'+ref(top.team.value)+'，公司为'+ref(top.company.value),
        '比较范围限于登记了相同技能的人。选配专业骨干时，还要结合对应岗位的工作表现。'):skill
      const peers=item?panel(6,item.name+'的同事评分为 '+item.own+'，部门中位数 '+ref(item.team.value)+'，公司 '+ref(item.company.value),
        '同一轮的同事评价反映协作体验。它与性格测评分别记录，不能相互替代。'):rating
      return result(x.overview.conclusion,top?'盘点'+x.overview.area+'方向的人选时，可把'+top.name+
        '作为专业匹配依据。涉及带队时，还需结合实际培养人才的成绩。':'专业水平缺少同项参照，现有同事反馈更适合用于了解协作表现。',registered,peers,load)
    }
      return result(x.remit,rare?handover:lead?'把授权限定在已承担过的专业范围，跨部门统筹另看共同成果。':
      '先核实本人对同类成果承担的最终责任，再确定是否列为牵头人选。',output,rare?skill:match,job)
    case 'career':return result(lead?'专业牵头有实绩支撑。评议管理后备，还缺培养接任者的结果。':
      '两条发展路径暂不能定论。现岗个人贡献和带人成效需要分别确认。',coaching,output,mentor,grade)
    case 'team':return result(x.coaching?.report!=null?'已有被辅导者的评价，尚不能证明已培养出能够接任的骨干。':
      '目前无法确认带人成效，个人交付成绩只能说明本人承担过的责任。',coaching,mentor,output,job)
    case 'style':if(x.personality?.report)return result(x.personality.brief+x.rating,
      '测评反映个人倾向。评估团队协作时，优先看同一时期的上级和同事反馈，并结合实际任职经历。',traits,rating,output)
      return result(x.personality?x.personality.brief+'偏好只用于理解协作方式。':'缺少有效的性格测评，仅看可见协作记录。',feedback,traits,rating,output)
    case 'move':return result(rare?'优先留岗支援。同岗仅本人登记这项能力，不能据此认定无人可替。整岗调配取决于原岗职责能否由其他人承担。':
      x.reuse?share:high?'目前没有可直接外借的人力余量依据。若需长期支援，原岗职责也要同步调整。':
      '暂不承诺整岗调出。还需原部门的接续安排和接收方的具体职责。',handover+(high?'即使短期支援，也要同步减少原岗任务。':''),skill,load,output)
    case 'share':return result(share,x.reuse?'接收部门能独立使用的成果先共享。确需长期依赖本人时，再评估原部门的接续成本。':
      '先核实接收部门需要的是成果使用权、专业支持还是长期岗位，再定人员归属。',reuse,skill,load)
    case 'capacity':if(x.overview.work){
      const w=x.overview.work
      return result(w.rate!=null&&w.rate>100?'本年累计工作已超过净应出勤，年度配置不宜再按完整人力增派。':
        '全年投入反映既有职责占用，判断能否调配还要看原岗位的人力接续。',
        '部门间调配应把原有职责与新增职责合并评估。休假和出差反映时间分布，不用于评价工作态度。',load,job,skill)
    }
      return result(x.atypical?'按工程师人数估算研发力量可能偏高，现有投入主要在管理协调。':
      high?'最近一期投入已超过净应出勤，不宜把这名员工再按一份新增人力计算。':
      '岗位在册不等于已有可配置的余量，当前不能据此增加投入承诺。',
      x.atypical?'先确认协调工作是否已成为长期职责。若是，研发配置和协调职责应分开核算。':
      '把原岗必须保留的职责和拟新增职责放在同一份人力预算中评议。',load,job,output)
    case 'rotate':return result(x.previous&&f?'已有跨岗经历和转入后的交付记录，可纳入衔接两类业务的考察。':
      '还缺前后岗位相互衔接的实绩，暂不能把履历跨度当成跨岗能力。','优先看两方共同认可的工作成果，再确认本人是否愿意长期承担衔接职责。',job,output,voice)
    case 'stretch':return result(x.atypical||high?'扩大职责前，优先处理原岗职责占用，避免一人承担两份完整责任。':
      down.some(p=>p.name==='资源支持')?'资源支持评价回落，应先明确新增责任能获得哪些保障。':
      '优先确认本人意愿和组织可提供的支持，不能从现有工时推定能长期加担。',rare?
      '先为“'+rare.name+'”安排后备，再确认本人是否愿意承担调整后的职责。':
      '新增授权与原职责调整一并决定，单独征询本人对长期安排的意见。',load,voice,skill)
    case 'backup':return result(rare?'原部门应优先安排“'+rare.name+'”的接续。登记集中还不能证明无人可替。':
      '现有同岗记录不足以指认哪项能力仅靠本人维持，不能据此认定原岗可以空出。',
      '以能独立承担同类交付为接续标准。若暂时找不到这样的记录，先保留原岗责任。',skill,output,job)
    case 'pipeline':return result(x.repeated&&m.grade==='初级'&&c?.middle!=null&&c.middle<=1?
      '可纳入中级梯队培养考察。同岗 '+c.total+' 人中'+(c.middle?'仅有 '+c.middle+' 名中级':'尚无中级人员')+'，本人已有多次独立交付。':
      '尚不能同时确认中级梯队缺口和本人对目标职责的胜任情况。','先按拟补岗位要求核实独立交付的范围与难度，培养考察与职级调整分开决定。',job,output,skill)
    case 'source':return result(rare?'先核实内部接续，单人登记还不足以支持新增招聘。':
      '单份画像不足以决定新增招聘，先核对内部可独立承担的范围。',
      '只有关键职责确有缺口、内部培养周期又赶不上业务需要时，再比较外部引进成本。',skill,job,output)
    case 'proof':return result(verified.length?'“'+verified.slice(0,2).join('”“')+'”有现岗贡献佐证，可列作部门盘点线索。':
      '暂时找不到能直接对应现岗验收的登记能力，不能按登记数量确认人才储备。',
      lead?'牵头与参与的责任范围不同，授权以本人实际负责的成果为限。':'核清本人在成果中的责任后，再认定可独立承担的能力。',match,output,grade)
    case 'succession':return result(x.repeated?'同类工作已有持续独立负责的记录，可以进入关键岗位接任考察。':
      '持续独立负责的证据仍不充分，暂不能按可直接接任安排。','接任前还要对照目标岗位的决策权限、责任跨度和原岗接续条件。',output,job,rating)
    case 'performance':return result(!annual?'缺少已发布的年度考核，现岗贡献可单列评议。':annual.period==='现岗'?
      '该年度在现岗任期内，可与同期个人贡献相互印证。':annual.period==='原岗'?
      '最近的年度考核属于原岗，不宜据此增减对现岗贡献的评价。':annual.period==='跨岗年度'?
      '最近考核跨越岗位变动，全年等级不能全部归到现岗。':'缺少对应的任职起止时间，先保留对现岗表现的判断。',
      f?'把现岗通过验收的工作和本人角色单列，下一次任用评议以拟任职责为准。':'先补齐现岗可归属本人的履职结果，避免用过往等级代替。',grade,output,job)
    case 'award':return result(x.awards.length?'荣誉记录可作为线索，个人评优还要核对同一成果中的本人职责。':
      '当前评优应以可归属本人的交付记录为准。','集体荣誉与个人功劳分别核实。处分资料尚未接入，不能视为已完成奖惩核查。',honor,output,job)
    case 'repeat':return result(x.repeated?'同类工作在不同日期多次独立牵头并通过验收，可以支持继续承担同类职责。':
      '暂未核实同一类工作在不同日期多次独立牵头的记录。','把同类工作的持续交付作为授权依据，跨专业承担更大责任仍需另外验证。',output,grade,match)
    case 'trust':return result(x.concern?'协作推进上，上级和同事的评价方向一致，不能只关注评分差距。':
      x.gap?'对“'+x.gap.name+'”的评价有分歧，两方观察到的场景需要分别核实。':
      '现有评价不支持偏信某一方，授权范围还要看实际承担的责任。',
      x.gap?.name==='人才辅导'?coaching:'专业责任参考本人交付，跨部门决策权还需共同成果和合作部门意见。',rating,output,grade)
    case 'sustain':return result(high&&down.length?'投入超过净应出勤，同时有回访项目回落。建议先评估长期人力安排能否维持。':
      l?.rate==null||!x.pulse.some(p=>p.before!=null)?'缺少可比的投入或回访记录，暂时无法判断现有安排能维持多久。':
      down.length?'回访有项目回落，增加长期责任前值得先了解本人遇到的支持问题。':
      '回访未见可比项目下降，仍不能据此认定有持续加担的空间。',
      '先确认长期职责、资源保障与本人意愿。投入和回访同时变化不能证明因果关系。',load,voice,output)
  }
}

// Free-form comparisons explicitly requested by the reader can span the usual decision groups.
const dimensions=[/基本信息|岗位变动|履历|任职时间/,/关键历练|历练|牵头经历|验收|交付|贡献/,/能力|技能|专长/,/性格|测评|雷达/,/成就|绩效|奖惩|年度考核|奖励/,/工作投入|投入|加班|工时|负荷|饱和度|休假|出差/,/敬业|回访|意愿|认同|360|协作评价|他人评价|领导评价|同事评价/]
function requested(x:EmployeeReading,question:string){
  const indices=dimensions.map((re,i)=>({i,start:question.search(re)})).filter(t=>t.start>=0).sort((a,b)=>a.start-b.start)
  if(indices.length<2)return []
  const e=evidence(x)
  const lookup=[e.job,e.output,e.match,e.traits,/奖|荣誉/.test(question)?e.honor:e.grade,e.load,e.voice]
  return indices.map(t=>lookup[t.i])
}

export function employeeReview(x:EmployeeReading,question:string,previous?:EmployeeReview,tab=0):EmployeeReview|undefined{
  if(previous?.owner!==x.member.id)previous=undefined
  const found=resolveQuestion(question,previous?.key,tab)
  if(!found)return
  const {intent,follow}=found
  const {key}=intent
  const decision=decide(x,key)
  let {conclusion,advice,panels}=decision
  let title:string=intent.title
  const exact=question.trim().replace(/[？?]$/,'')===intent.question.slice(0,-1)
  const asked=exact||follow||key==='repeat'?[]:requested(x,question)
  const comparison=!!(follow==='evidence'||/表格|对照表/.test(question))
  if(asked.length){
    panels=[...asked,...panels.filter(p=>!asked.some(t=>t.index===p.index))].slice(0,Math.max(3,asked.length))
    const has=(i:Topic)=>asked.some(p=>p.index===i)
    if(has(5)&&has(4)&&!has(6)){
      title='实际投入与年度绩效'
      conclusion=x.annual[0]?.period==='现岗'?'工时说明责任占用，年度评价仍要看同期可归属的成果。':'投入和考核期间还不能直接对应，不能用工时高低解释年度绩效。'
      advice='决定新增职责时，应把原岗负荷和承担周期一并纳入考虑。'
    }else if(has(5)&&has(6)){
      title=x.isExecutive?'工作负荷与敬业度':'工作负荷与回访变化'
      ;({conclusion,advice}=decide(x,'sustain'))
    }else if(has(3)&&has(6)){
      title='性格测评与协作评价'
      ;({conclusion,advice}=decide(x,'style'))
    }else if(has(3)&&has(4)&&!has(6)){
      title='性格测评与绩效表现'
      conclusion=x.performance.summary+'测评反映工作偏好，不直接解释绩效变化。'
      advice='比较岗位适应情况时，优先看同一任期内的考核结果与职责变化。'
    }else if(has(6)&&has(4)){
      title='协作反馈与任职评价'
      conclusion=x.gap?'协作评价存在分歧，年度考核不能消除这项分歧。':'工作偏好不参与绩效评定，协作表现要与本人同期成果相互印证。'
      advice='专业职责看任期内的个人交付，扩大协同责任另看合作部门对共同成果的评价。'
    }else if(has(2)&&has(1)){
      title='登记专长与专业历练'
      ;({conclusion,advice}=decide(x,'proof'))
    }else if(has(2)&&has(4)){
      title='绩效与专业能力的印证'
      conclusion=x.annual[0]?.period==='现岗'?'年度考核反映整体表现，具体专长仍要看本人在同类工作中实际承担的责任。':'年度考核与现岗能力缺少同一任期的对照，暂不据此认定专业水平。'
      advice='人才盘点应区分原岗的考核结果和当前岗位的技能要求。'
      if(!has(1))panels=[...asked,evidence(x).output]
    }
  }
  if(follow&&previous){
    const proof=follow==='evidence'
    title=previous.title.split(' · ')[0]+(proof?' · 判断依据':' · 决策条件')
    const base=previous.panels
    panels=proof?base:[base[1],base[0],...base.slice(2)]
    conclusion=proof?base[0].fact+'。'+base[1].fact+'。':previous.advice
    advice=proof?previous.advice:base[1].reason
  }
  const support=panels.slice(0,2).filter(p=>!conclusion.includes(p.fact)&&!(key==='proof'&&p.index===2&&x.repeated)).map(p=>p.fact.replace(/。$/,'')+'。').join('')
  const lines=follow==='evidence'?[conclusion,advice]:[conclusion,support,advice]
  return {owner:x.member.id,key,title,question,conclusion,advice,panels,lines,comparison}
}

export function employeeAnswer(x:EmployeeReading,question:string,tab:number){
  return employeeReview(x,question,undefined,tab)?.lines??['当前演示只分析这位员工的履职与人员配置。可从下方推荐问题继续。']
}
