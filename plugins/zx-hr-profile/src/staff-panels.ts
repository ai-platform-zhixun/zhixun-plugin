import type {Panel,Criteria,Row} from './department-report.ts'
import type {Signals} from './org-reading.ts'
import {shortRole,type Review} from './structure-review.ts'
import {personnelDefaults,staffFindings,percent,add} from './staff-rules.ts'

const sumRows=(rows:Row[])=>add(rows.map(r=>r[1]))
export function staffPanels(s:Signals,d:Review,criteria:Criteria,filter=''):Panel[]{
 const c={...personnelDefaults,...criteria},e=s.department!.staff
 const checks=staffFindings(s,c)
 const selected=(j:string)=>!filter||shortRole(j)===filter
 const role=d.jobs.find(j=>j.name===filter)
 const n=role?.n??d.policy.count
 const ages=role?[role.young,n-role.young-role.senior,role.senior]:s.facts.ages
 const [y,m,o]=ages
 const ageLabel=n<10?'小样本仅显示分布':100*y>(c.young??50)*n?'年轻型队伍':
   100*o>=c.olderLine*n&&100*y<c.youthFloor*n?'年龄偏高型队伍':
   100*m<c.midFloor*n&&Math.min(o,y)*100>=30*n?'中间年龄层偏薄':'年龄结构'
 const ten=e.tenure.filter(([j])=>selected(j)).sort((a,b)=>add(b.slice(1,5) as number[])-add(a.slice(1,5) as number[]))
 const total=(i:number)=>add(ten.map(r=>Number(r[i])))
 const prof=role?add(role.levels):d.prof,fresh=total(1)+total(2)+total(3)
 const panels:Panel[]=[]
 const scope=filter||'全部门'
 const groups=['年龄与新老搭配','人才梯队与专业背景','人员来源与人岗适配','人员稳定与构成']
 function push(id:string,name:string,kind:Panel['kind'],labels:string[],rows:Row[],title:string,rule:string,analysis:string,advice:string,fact:string,base:string){
   const result=filter&&panels.length<4?undefined:checks.find(x=>x.key===id)
   const warn=result?.warn||id==='tenure'&&(!filter&&d.staffAlert)
   const area=groups[Math.floor(panels.length/2)]
   panels.push({id,tab:2,area,name,kind,labels,rows,title:warn&&result?result.title:title,
    keys:warn?[id==='tenure'?'fresh':id]:[],analysis:result?.proof??analysis,advice:result?.advice??advice,
    detail:[rule,base],fact,comparison:result?.comparison})
 }
 const registered='在册 '+n+' 人',special='专业人员 '+prof+' 人'
 push('ages','年龄结构','ring',['人数'],[['35 岁以下',y],['35 至 44 岁',m],['45 岁及以上',o]],
   '35 岁以下 '+y+' 人，45 岁及以上 '+o+' 人',
   '至少 10 人时，35 岁以下超过 '+(c.young??50)+'% 为年轻型。45 岁及以上达到 '+c.olderLine+'% 且 35 岁以下不足 '+c.youthFloor+'% 为年龄偏高型。两端均至少 30% 且中间不足 '+c.midFloor+'% 为中间层偏薄。年龄本身不提醒。',
   scope+'中 35 岁以下占 '+percent(y,n)+'。单期数据只能描述队伍构成，不能证明正在年轻化。',
   '结合实际从业经历和关键技能储备判断岗位接续情况。',ageLabel+' · 35 岁以下占 '+percent(y,n),registered)
 const deficit=Math.ceil(d.prof*(c.fresh??25)/100)-d.fresh
 push('tenure','新老人员搭配','stack',['新入 · 从业满5年','新入 · 不足3年',...(total(3)?['新入 · 3至不足5年']:[]),'更早入集团'],
   ten.map(([j,a,b,g,h])=>[shortRole(j),a,b,...(total(3)?[g]:[]),h]),
   (!filter&&d.staffAlert)?'近三年加入人员占比低于下限，差 '+deficit+' 人':'近三年加入 '+fresh+' 人，其中 '+total(1)+' 人从业满五年',
   '专业人员首次入集团不足三年的占比下限为 '+(c.fresh??25)+'%。部门整体判断，集团内部流动不计入新人。',
   '全部门 '+d.prof+' 名专业人员中，近三年加入 '+d.fresh+' 人，占 '+percent(d.fresh,d.prof)+'。'+((!filter&&d.staffAlert)?'低于 '+c.fresh+'% 下限，近期加入者中既有成熟人才，也有初入职场者，补充经验和补充新人要分开安排。':'')+scope+'新加入人员中，'+total(5)+' 人已从业满十年，'+total(2)+' 人从业不足三年。',
   (!filter&&d.staffAlert)?'在已有补员计划中保留新人入口，优先补充经验梯队偏薄的专业方向。差额不直接折算为新增编制。':'有经验者先熟悉交易业务与内部规范，初入职场者侧重工程实践。',
   '近三年加入占 '+percent(fresh,prof)+' · 全部门下限 '+(c.fresh??25)+'%',special)
 const matrix=['不足3年','3至不足5年','5至不足10年','满10年'].map((label,i):Row=>{
   const part=e.matrix.filter(([j,k])=>selected(j)&&i===k)
   return [label,...[2,3,4].map(a=>add(part.map(r=>Number(r[a]))))]
 })
 push('pipeline','人才梯队','heat',['初级及以下','中级','高级及以上'],matrix,
   '初级人员中 '+matrix[3][1]+' 人已从业满十年',
   c.reserveMin?c.staffJob+' · '+c.track+'连续两季少于 '+c.reserveMin+' 人时提醒。':'同岗位经验储备连续两季低于下限才提醒。单档为空、年资与职级差异不单独提醒。',
   '从业年限反映全部工作经历。初级人员中从业满十年的有 '+matrix[3][1]+' 人，不能直接认定为晋升受阻。',
   '对照同类模块交付、技术评审和复杂问题处理记录，再评估中级岗位储备。','从业年限 × 职级 · 人数',special)
 const education=e.schools.filter(([j])=>selected(j))
 const by=(i:1|2)=>Array.from(new Set(education.map(r=>r[i]))).map((l):Row=>[l,add(education.filter(r=>r[i]===l).map(r=>r[3]))]).sort((a,b)=>b[1]-a[1])
 const majors=by(2)
 push('education','学历与专业背景','bars',['专业人数'],majors,'覆盖 '+majors.length+' 类专业背景',
   c.majorMin?c.staffJob+' · '+c.major+'至少 '+c.majorMin+' 人，认可等效的项目或资格证明。':'按岗位指定必需专业方向，核对认可的等效经历后仍不足才提醒。',
   '以最近完成的学段统计 '+sumRows(majors)+' 人。专业名称只能说明学习背景，不能代替开发能力。',
   '围绕工程实现和场景设计分别核对项目经验，再确定补充方向。',by(1).map(([l,v])=>l+' '+v+' 人').join(' · '),special)
 const [ext,both,rot,none,verified]=e.paths
 push('origins','工作经历与人员来源','ring',['经历人数'],[['仅外部经历',ext],['两者兼有',both],['仅轮岗经历',rot],['两者皆无',none]],
   '外部经历 '+(ext+both)+' 人，轮岗经历 '+(rot+both)+' 人',
   c.historyMin?'近三年'+c.history+'经历至少 '+c.historyMin+' 人，须完成核验。':'按重点工作确认必要经历、参与角色和最低人数。外部经历不等同于外部招聘。',
   '两类经历兼有 '+both+' 人。外部经历中有 '+verified+' 人已有核验记录，其余 '+(ext+both-verified)+' 人仅有本人陈述。',
   '重点核对与模型部署和工程接入相关的项目职责与成果。','外部经历已核 '+verified+' 人 · 仅本人陈述 '+(ext+both-verified)+' 人','专业人员 '+d.prof+' 人')
 const auth=e.access[0]
 push('fit','人岗适配','table',['有效经办','人数下限','到期提醒期内'],e.access.map(([,name,,v,days])=>[name,v,c.authMin,(days??[]).filter(day=>day<=c.renewDays).length]),
   auth?auth[1]+'有 '+auth[3]+' 人持有效经办授权':'本期没有可比的经办授权条件',
   '仅对岗位要求中须授权的具体职责核对部门范围、权限、生效状态与期限。'+(c.authMin?'下限 '+c.authMin+' 人，提前 '+c.renewDays+' 天检查续期。':'未设人数下限。'),
   '经办授权适用于实际承担该职责的人员。不能根据授权数量推断其他人员不符合岗位条件。',
   '结合经办分工和连续性要求决定是否需要增加授权或办理续期。',auth?shortRole(auth[0])+' · '+auth[2]+'能力 · 经办须授权':'按职责核对','部门授权')
 const last=s.team.last,now=d.policy.count
 const changes:Row[]=e.arrivals.map(([j,,v])=>[shortRole(j),v])
 if(last!=null&&now-last!==sumRows(changes))changes.push(['其他净变动',now-last-sumRows(changes)])
 const net=last==null?null:now-last
 push('flow','人员流动与稳定性','compare',['人数'],[...(last==null?[]:[['上月末',last] as Row,...changes]),['本期',now]],
   net==null?'当前在册 '+now+' 人':net===0?'本月在册人数持平':'本月净'+(net>0?'增 ':'减 ')+Math.abs(net)+' 人',
   c.exitLine?c.staffJob+'近 90 天非计划离开集团达 '+c.exitLine+' 人时提醒。':'组织调整和轮岗到期单列。确认关键岗位非计划流出后再判断。',
   (e.arrivals.map(([j,day,v])=>day.slice(5)+' '+shortRole(j)+'入职 '+v+' 人').join('，')||'本期无首次加入人员')+'。单月净变化不能证明长期稳定。',
   '用新成员到岗后的完整月份观察岗位负荷，避免用人员变化解释此前的高负荷。','近 90 天离开集团 '+add(e.exits.map(r=>r[1]))+' 人','在册 '+now+' 人')
 const visible=(v:number|null)=>v!=null&&Math.min(v,now-v)>=c.privacyMin
 const sex:Row[]=visible(s.facts.men)&&visible(s.facts.women)?[['男性',s.facts.men],['女性',s.facts.women]]:[]
 const employment=s.department!.employment.map(([k,v])=>(k||'未登记')+' '+v+' 人').join(' · ')
 push('mix','队伍基本构成','ring',['人数'],sex,employment,
   '仅对明文限制的岗位用工形式和已确认的例外作判断。敏感分组及其补集少于 '+c.privacyMin+' 人时隐藏。',
   '用工、性别和党员汇总分别统计。党员数据只到部门，不能据此推断岗位分布。','用工条件以岗位政策与审批记录为准。',
   visible(s.facts.party)?'部门党员 '+s.facts.party+' 人':'党员分组不展示','在册 '+now+' 人')
 return panels
}
