import {coverage} from '../staff-rules.ts'
export const staffLabels={
  olderLine:'年龄偏高型参考线',youthFloor:'年轻人员比例下界',midFloor:'中间年龄层参考线',staffJob:'适用岗位',
  track:'关键经历',reserveMin:'季度储备下限',priorCount:'上季确认人数',reserveCount:'本季确认人数',
  major:'专业方向',majorMin:'专业覆盖下限',acceptedMajor:'等效经历另计人数',
  history:'必要经历',historyMin:'经历人数下限',historyCount:'已核经历人数',authMin:'有效经办授权下限',renewDays:'续期提醒天数',
  exitLine:'非计划流出关注线',unplanned:'已确认非计划流出',contractOnly:'限定劳动合同',exceptionsChecked:'确认无获批例外',privacyMin:'小样本隐藏下限'
}
export function StaffSettings({props,NumberField,Switch}){
 const {c,set,f}=props
 const s=f.d.signals
 const {number,degree,departures}=coverage(s,c)
 const field=(k,max=35,unit='人',min=0)=><NumberField {...props} k={k} text={staffLabels[k]} min={min} max={max} unit={unit}/>
 const input=(k,reset)=><label className="fieldrow">{staffLabels[k]}<input type="text" maxLength={30} value={c[k]} onChange={e=>set({[k]:e.target.value,...reset})}/></label>
 const amount=(k,max)=><label className="fieldrow">{staffLabels[k]}<select value={c[k]??''} onChange={e=>set({[k]:e.target.value===''?undefined:Number(e.target.value)})}>
   <option value="">未确认</option>{Array.from({length:max+1},(_,i)=><option key={i} value={i}>{i} 人</option>)}
 </select></label>
 return <div className="pf-kb">
   <p>人数下限为 0 时关闭该项提醒。未确认的经历不按 0 人计算。</p>
   <label className="fieldrow">岗位标准适用范围<select value={c.staffJob} onChange={e=>set({staffJob:e.target.value,reserveCount:undefined,priorCount:undefined,acceptedMajor:undefined,unplanned:undefined,exceptionsChecked:false})}>
    {f.jobs.map(j=><option key={j.name}>{j.name}</option>)}</select></label>
   <details><summary>年龄结构 · 描述标签</summary>
   {field('olderLine',100,'%',1)}{field('youthFloor',100,'%',1)}{field('midFloor',100,'%',1)}
   <p>至少 10 人时显示标签。年龄不单独触发提醒。</p></details>
   <details><summary>人才梯队 · {c.staffJob}</summary>
   {input('track',{priorCount:undefined,reserveCount:undefined})}{field('reserveMin')}
   {amount('priorCount',number)}{amount('reserveCount',number)}
   <p>仅计经确认的同类项目经历。连续两季不足才提醒。</p></details>
   <details><summary>学历与专业背景 · {c.staffJob}</summary>
   {input('major',{acceptedMajor:undefined})}{field('majorMin')}
   <p>最近完成学段的对应专业有 {degree} 人。计算机科学及计算机科学与技术合并为计算机类。</p>
   {amount('acceptedMajor',Math.max(0,number-degree))}</details>
   <details><summary>工作经历与人员来源 · 全部门</summary>
   {input('history',{historyCount:undefined})}{field('historyMin')}{amount('historyCount',f.prof)}
   <p>核对近三年项目职责和成果后填写人数，不直接采用本人陈述。</p></details>
   <details open><summary>人岗适配 · 须授权的职责</summary>
   {s.department.staff.access.map(([role,name,kind,n])=><p key={role+name}>{role} · {name} · {kind}能力，当前 {n} 人持有效经办授权。</p>)}
   {field('authMin')}{field('renewDays',180,'天',0)}</details>
   <details><summary>人员流动与稳定性 · {c.staffJob}</summary>
   <p>近 90 天有 {departures} 人离开集团。核实原因后排除组织调整和计划流动。</p>
   {field('exitLine')}{amount('unplanned',departures)}</details>
   <details><summary>队伍基本构成 · {c.staffJob}</summary>
   <Switch {...props} label="仅允许劳动合同用工" k="contractOnly"/>
   {c.contractOnly&&<Switch {...props} label="已核对且没有获批例外" k="exceptionsChecked"/>}
   {field('privacyMin',20,'人',5)}<p>性别与党员仅显示部门汇总，隐藏过小的分组和可反推的补集。</p></details>
 </div>
}
