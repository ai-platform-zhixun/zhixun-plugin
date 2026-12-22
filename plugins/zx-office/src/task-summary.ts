import {appendTables,resultTable,type Table} from './sheet-sources.ts'
import type {SheetAuthority} from './sheet-authority.ts'

type Choice=Extract<SheetAuthority,{kind:'tasks'}>['chart']
const states=['已完成','进行中','未开始','待核','已取消']
const header={bg:{rgb:'#17455B'},cl:{rgb:'#FFFFFF'},bl:1}
const total={bg:{rgb:'#DCF1ED'},cl:{rgb:'#12473F'},bl:1}
function letter(index:number){
  let value=''
  for(let n=index+1;n>0;n=Math.floor((n-1)/26))value=String.fromCharCode(65+(n-1)%26)+value
  return value
}

export function taskSummary(tables:Table[],name:string,chart:Choice,byPerson=false){
  if(chart==='unsupported')throw Error('可按全部部门比较任务状态。请确认汇总范围，或先生成任务进度汇总表，再选择数据制图。')
  const detail=appendTables(tables)
  detail.name=name
  const last=detail.rowCount
  const headers=Object.values(detail.matrix[0]).map(c=>String(c.v))
  const index=(...aliases:string[])=>{
    const cols=headers.flatMap((v,i)=>aliases.includes(v)?[i]:[])
    if(cols.length!==1)throw Error('请提供唯一的“'+aliases[0]+'”列。')
    return cols[0]
  }
  const dept=index('部门','报送部门','责任部门')
  const key=index('任务编号','事项编号','课程编号','培训编号')
  const state=index('状态','任务状态','完成状态','培训状态')
  const staff=byPerson?index('工号','员工编号'):-1
  const person=byPerson?index('姓名','员工姓名'):-1
  const roster=new Map<string,{dept:string;id:string;name:string;counts:number[]}>()
  const groups=new Map<string,number[]>()
  const seen=new Map<string,string>()
  const locations=headers.length-3
  for(let i=1;i<last;i++){
    const row=detail.matrix[i]
    const at=row[locations].v+' · '+row[locations+1].v+' 第 '+row[locations+2].v+' 行'
    const label=row[dept]?.v,id=row[key]?.v
    // COUNTIF interprets wildcards, comparisons and numeric text as criteria.
    if(typeof label!=='string'||!label.trim()||label!==label.trim()||label.length>80||
       /[*?~]|^[=<>]|^合计$|^总计$/.test(label)||Number.isFinite(Number(label)))
      throw Error(at+' 部门为空或不能精确匹配。')
    if(!(typeof id==='string'&&id.trim()===id&&id||typeof id==='number'&&Number.isSafeInteger(id)))
      throw Error(at+' 请核对任务编号。')
    const k=states.indexOf(String(row[state]?.v))
    let owner=label.toLowerCase()
    if(byPerson){
      const number=row[staff]?.v,display=row[person]?.v
      if(typeof number!=='string'||!/^[A-Za-z0-9_-]{1,40}$/.test(number)||
          typeof display!=='string'||!display.trim())throw Error(at+' 请核对文本工号及姓名。')
      owner=number.toUpperCase()
      const employee=roster.get(owner)??{dept:label,id:number,name:display,counts:[0,0,0,0]}
      if(employee.dept!==label||employee.id!==number||employee.name!==display)
        throw Error(at+' 同一工号的姓名或部门不一致。')
      if(k!==4){
        employee.counts[0]++
        employee.counts[k===0?1:k===1||k===2?2:3]++
      }
      roster.set(owner,employee)
    }
    const code=JSON.stringify([owner,String(id)])
    if(seen.has(code))throw Error(at+' 与 '+seen.get(code)+(byPerson?' 的工号和课程编号重复。':' 的部门和任务编号重复。'))
    seen.set(code,at)
    const counts=groups.get(label)??[0,0,0,0,0,0]
    counts[k<0?3:k]++
    if(k!==4)counts[5]++
    groups.set(label,counts)
  }
  const labels=[...groups.keys()]
  if(new Set(labels.map(v=>v.toLowerCase())).size!==labels.length)throw Error('部门名称仅大小写不同，请先统一。')
  if(labels.length>300)throw Error('部门超过 300 个，请分批汇总。')
  if(chart!=='none'&&labels.length>20)throw Error('部门超过 20 个，请先生成汇总表，再选择部分部门制图。')
  const expected=[...groups.values()]
  const sums=expected.reduce((a,row)=>a.map((n,j)=>n+row[j]),[0,0,0,0,0,0])
  expected.push(sums)
  const summary=resultTable('部门进度',['部门',...states,'应办','完成率'],[...labels,'合计'].map(v=>[v]))
  const end=labels.length+1
  const ref=(i:number)=>"'"+name.replaceAll("'","''")+"'!$"+letter(i)+'$2:$'+letter(i)+'$'+last
  const departments=ref(dept),statuses=ref(state)
  for(let r=2;r<=end+1;r++){
    const cells=summary.matrix[r-1],sum=r===end+1
    const formula=(col:number,f:string,percent=false)=>{
      cells[col]={f:'='+f,s:{...(sum?total:{}),...(percent?{n:{pattern:'0.0%'}}:{})}}
    }
    for(const j of [1,2,3,5,6]){
      const col=letter(j)
      if(sum)formula(j,'SUM('+col+'2:'+col+end+')')
      else if(j===6)formula(j,'COUNTIF('+departments+',A'+r+')-F'+r)
      else formula(j,'COUNTIFS('+departments+',A'+r+','+statuses+','+col+'$1)')
    }
    formula(4,'G'+r+'-SUM(B'+r+':D'+r+')')
    formula(7,'IF(G'+r+'=0,"",B'+r+'/G'+r+')',true)
    if(sum)cells[0].s=total
  }
  const plans=[detail,summary]
  const people:(string|number)[][]=[]
  if(byPerson){
    if(roster.size>2000)throw Error('逐人汇总超过 2000 人，请按部门分批处理。')
    const employees=[...roster.values()]
    const list=resultTable('人员进度',['部门','工号','姓名','应办','已完成','未完成','待核','跟踪结果'],
      employees.map(p=>[p.dept,p.id,p.name]))
    const ids=ref(staff)
    for(const [i,p] of employees.entries()){
      const r=i+2,[all,done,pending,unknown]=p.counts
      people.push([all,done,pending,unknown,!all?'无应办':unknown?'待核':pending?'需跟进':'已完成'])
      const count=(status:string)=>'COUNTIFS('+ids+',B'+r+','+statuses+',"'+status+'")'
      const row=list.matrix[i+1]
      row[3]={f:'=COUNTIF('+ids+',B'+r+')-'+count('已取消')}
      row[4]={f:'='+count('已完成')}
      row[5]={f:'='+count('进行中')+'+'+count('未开始')}
      row[6]={f:'=D'+r+'-E'+r+'-F'+r}
      row[7]={f:'=IF(D'+r+'=0,"无应办",IF(G'+r+'>0,"待核",IF(F'+r+'>0,"需跟进","已完成")))'}
    }
    list.columnWidths=[{startColumn:0,endColumn:0,width:146},{startColumn:1,endColumn:7,width:70}]
    plans.push(list)
  }
  for(const t of plans)for(const cell of Object.values(t.matrix[0]))cell.s=header
  detail.columnWidths=[{startColumn:0,endColumn:locations-1,width:160},
    {startColumn:locations,endColumn:locations+2,width:210}]
  summary.columnWidths=[{startColumn:0,endColumn:0,width:146},{startColumn:1,endColumn:7,width:68}]
  const long=labels.some(v=>[...v].length>6)
  const visual=chart==='none'?undefined:{chartType:chart==='auto'?(long?'bar':'column'):chart,
    dataRange:'A1:E'+end,anchorCell:'A'+(end+4),title:'各部门任务进度（件）'}
  const message=labels.length+' 个部门，共 '+(last-1)+' 件。应办 '+sums[5]+' 件，已完成 '+sums[0]+
    ' 件，待核 '+sums[3]+' 件。已取消 '+sums[4]+' 件不计入应办。状态空白或未识别计入待核。'
  const follow=byPerson?'\n共 '+people.length+' 人。'+['已完成','需跟进','待核','无应办']
    .map(label=>label+' '+people.filter(p=>p[4]===label).length+' 人').join('，')+'。':''
  return {plans,expected,people,visual,message:message+follow}
}
