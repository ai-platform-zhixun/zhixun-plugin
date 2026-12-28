import { bandNames, details, managementText, share, sum, type Staffing } from './staffing'

export function ManagementEvidence({policy:r,open}:{policy:Staffing;open:(name:string)=>void}){
  const names=r.departments.filter(d=>d.planned>d.deputies)
  return <div className="pf-staffing">
    <p><b>管理岗 {r.heads+r.deputies} 人</b>　占在册 {share(r.heads+r.deputies,r.count)}　按计划 {share(r.expected+r.planned,r.count)}</p>
    <p>{managementText(r)}</p>
    {names.length>0&&<div>{names.map(d=><button key={d.label} type="button" className="pf-link"
      onClick={()=>open(d.label)}>{d.label}缺 {d.planned-d.deputies} 名副职</button>)}</div>}
    <small>部门在册 30 人内最多配 2 名管理人员，此后每 15 人增加 1 名。副职按计划核对，职数差额单列。</small>
  </div>
}

export function ProfessionalGrades({policy:r}:{policy:Staffing}){
  const n=sum(r.bands),active=sum(r.activeBands)
  return <div className="pf-professional">
    <table aria-label="专业职级比例">
      <thead><tr><th>专业职级</th><th>在册 {n} 人</th>
        {r.leave>0&&<th>在岗 {active} 人</th>}{r.reference&&<th>参考</th>}</tr></thead>
      <tbody>{bandNames.map((label,i)=><tr key={label}>
        <th scope="row">{label}</th>
        <td><b>{r.bands[i]} 人</b> {share(r.bands[i],n)}</td>
        {r.leave>0&&<td><b>{r.activeBands[i]} 人</b> {share(r.activeBands[i],active)}</td>}
        {r.reference&&<td>{r.reference[i]}%</td>}
      </tr>)}</tbody>
    </table>
    <p>在册明细（不含正副职）</p>
    <p>{details(r.grades).split('、').map((item,i)=><span key={item}>{i?'、':''}{item}</span>)}</p>
  </div>
}
