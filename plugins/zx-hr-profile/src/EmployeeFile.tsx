import type { EmployeeReading } from './employee-reading'

type Detail={x:EmployeeReading}
type Cell=string|number|null|undefined
const joined=(...cells:Cell[])=>cells.filter(Boolean).join(' · ')
const range=(start?:string,end?:string|null)=>[start,end||'至今'].filter(Boolean).join(end?' 至 ':' ')
const role=(value?:string)=>value&&value!=='成员'?value:''
function Facts({title,items}:{title:string;items:[string,Cell][]}){
  const visible=items.filter(([,v])=>v!=null&&v!=='')
  if(!visible.length)return null
  return <section><h4>{title}</h4><dl>{visible.map(([key,value])=>
    <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></section>
}

function Rows({title,labels,rows}:{title:string;labels:string[];rows:Cell[][]}){
  if(!rows.length)return null
  const cols=labels.map((_,i)=>i).filter(i=>rows.some(r=>r[i]!=null&&r[i]!==''))
  return <section><h4>{title}</h4><table aria-label={title}>
    <thead><tr>{cols.map(i=><th scope="col" key={i}>{labels[i]}</th>)}</tr></thead>
    <tbody>{rows.map((r,index)=><tr key={index}>
      {cols.map(i=><td key={i} data-label={labels[i]}>{r[i]||'—'}</td>)}
    </tr>)}</tbody>
  </table></section>
}

export function EmployeeFile({x}:Detail){
  const {member:m,archive:a,overview:b}=x
  const f=a.file
  const posts:Cell[][]=f?.posts?.length?f.posts.map(([start,end,department,job,position,grade,relationship,change])=>
    [range(start,end),department,joined(job,role(position)),start===x.home?.生效日&&relationship==='主岗'?m.grade:grade,joined(change,relationship!=='主岗'?relationship:'')]):
    a.posts.map(r=>[range(r.生效日,r.止日),r.部门,r.岗位,null,r.关系])
  const outside=b.external.map(r=>[range(r.start,r.end),r.name,r.note,null,'入职前'])
  const education=f?.study?.length?f.study.map(([start,end,school,major,degree,award,form,result])=>
    [range(start,end),school,major,joined(degree,award),joined(form,result)]):
    x.education.map(e=>[range(e.入学月,e.结束月),e.学校,e.专业,joined(e.学历,e.学位),e.学习方式])
  return <div className="ex-file">
    <Facts title="个人资料" items={[
      ['姓名',m.name],['性别',f?.gender],['出生年月',f?.birth],['年龄',a.age!=null?a.age+' 岁':null],
      ['民族',f?.ethnicity],['籍贯',f?.origin],['政治面貌',f?.affiliation],['参加工作',a.started],
    ]}/>
    <Facts title="任职信息" items={[
      ['所属单位',m.unit],['所在部门',m.department],['岗位',m.job],['职级',m.grade],
      ['职务',m.position],['岗位序列',m.family],['专业方向',b.area],['用工形式',f?.employment],
      ['入职集团',f?.joined],['现岗起始',x.home?.生效日],['集团工龄',a.groupYears],['现岗年限',a.jobYears],
      ['在册状态',f?.status],['从业年限',a.careerYears],['岗位关系',x.home?.关系],
      ['任职份额',x.home?.['份额（%）']?Number(x.home['份额（%）'])+'%':null],
    ]}/>
    <Rows title="教育经历" labels={['起止时间','学校','专业','学历与学位','学习情况']} rows={education}/>
    <Rows title="工作履历" labels={['起止时间','单位或部门','岗位与职务','职级','任职变动']}
      rows={[...outside,...posts].sort((l,r)=>String(l[0]).localeCompare(String(r[0])))}/>
    <Rows title="资格与证照" labels={['资格名称','等级','取得日期','有效期至']}
      rows={x.certs.map(r=>[r.名称,r.等级,r.取得日,r.截止日])}/>
    <section><h4>近三年绩效</h4><div className="ex-file-grades">
      {x.performance.series.slice().reverse().map((r,i)=><div key={i}><span>{x.performance.year-2+i} 年</span>
        <b>{r?.result||'暂无记录'}</b>{r&&r.level>=0&&<small>{r.period}</small>}</div>)}
    </div></section>
    <small>资料截至 {a.when}</small>
  </div>
}
