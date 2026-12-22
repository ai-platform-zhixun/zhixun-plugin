import {prepare,resultTable,type Table,type Scalar} from './sheet-sources.ts'

const fields={
  花名册:'工号 姓名 部门',部门报送:'工号 姓名 部门 截止日期',人员变动:'工号 生效日期 变动类型 调入部门',
  每日考勤:'工号 日期 出勤状态',请假出差:'工号 日期 类型 审批状态',
  应训清单:'工号 年度 课程编号',培训记录:'工号 年度 课程编号 培训状态',
}
type Role=keyof typeof fields
type Row={id:string;get:(field:string)=>string;ref:string}
function date(row:Row,field:string){
  const value=row.get(field)
  if(/^\d{4}-\d\d-\d\d$/.test(value)){
    const date=new Date(value)
    if(Number.isFinite(+date)&&date.toISOString().startsWith(value))return value
  }
  throw Error(row.ref+' 的'+field+'请使用有效的 YYYY-MM-DD 文本。')
}
function grouped(rows:Row[],key:(r:Row)=>string){
  const groups=new Map<string,Row[]>()
  for(const row of rows){
    const k=key(row)
    if(!groups.has(k))groups.set(k,[])
    groups.get(k)!.push(row)
  }
  return groups
}
function readBatch(tables:Table[]){
  const batch=new Map<Role,Row[]>()
  for(const t of tables){
    const role=t.name.trim() as Role
    if(!Object.hasOwn(fields,role))throw Error('无法识别工作表，请核实表名：'+role)
    const {header,sources:[source]}=prepare([t])
    const cols=new Map(header.map((h,i)=>[h,i]))
    for(const field of fields[role].split(' '))if(!cols.has(field))throw Error(source.where+' 缺少'+field)
    const rows=batch.get(role)??[]
    for(const i of source.rows){
      const get=(field:string)=>String(t.matrix[i][cols.get(field)!]?.v??'').trim()
      const ref=t.fileName+' · '+role+' · '+(i+1)
      const id=get('工号')
      if(!id||typeof t.matrix[i][cols.get('工号')!]?.v!=='string')throw Error(ref+' 请核对工号，须为非空文本并保留前导零。')
      rows.push({get,ref,id})
    }
    batch.set(role,rows)
  }
  return batch
}

export function staffAudit(tables:Table[],write:boolean){
  const batch=readBatch(tables)
  const need=(key:Role)=>{
    const rows=batch.get(key)
    if(!rows)throw Error('缺少工作表：'+key)
    return rows
  }
  const people=new Map<string,Row>()
  for(const r of need('花名册')){
    if(people.has(r.id)||!r.get('姓名')||!r.get('部门'))throw Error(r.ref+' 名册工号重复或信息不全。')
    people.set(r.id,r)
  }
  if(!people.size)throw Error('花名册为空。')
  const details:Scalar[][]=[],summary:Scalar[][]=[],coverage:Scalar[][]=[]
  const lines:string[]=[]
  let section='',start=0
  function issue(reason:string,r:Row,key:string,expected:string,actual:string,other?:Row){
    details.push([section,reason,r.id,key,expected,actual,r.ref,other?.ref??''])
  }
  function finish(scope:string,n:number,info:string){
    const count=details.length-start
    summary.push([section,scope,n,count,info])
    const reasons=new Map<string,number>()
    for(const row of details.slice(start)){
      const key=String(row[1])
      reasons.set(key,(reasons.get(key)??0)+1)
    }
    const breakdown=[...reasons].map(([reason,n])=>reason+' '+n+' 项').join('、')
    lines.push(section+'（'+scope+'）待核 '+count+' 项，'+info+(count?'。'+breakdown:''))
    start=details.length
  }
  if(batch.has('部门报送')||batch.has('人员变动')){
    section='花名册'
    const reports=need('部门报送')
    const dates=new Set(reports.map(r=>date(r,'截止日期')))
    if(dates.size!==1)throw Error('部门报送须有唯一截止日期。')
    const cutoff=[...dates][0]
    const current=new Map([...people].map(([id,row])=>[id,{dept:row.get('部门'),row}]))
    const events=(batch.get('人员变动')??[]).map(r=>({r,day:date(r,'生效日期')}))
    const seen=new Set<string>()
    for(const {r,day} of events.sort((a,b)=>a.day.localeCompare(b.day))){
      if(day>cutoff)continue
      const k=JSON.stringify([r.id,day])
      const type=r.get('变动类型'),dept=r.get('调入部门')
      if(!current.get(r.id)?.dept||seen.has(k)||!(type==='离职'||type==='调动'&&dept))
        throw Error(r.ref+' 人员变动有歧义，请核对工号、生效日和调入部门。')
      seen.add(k)
      current.set(r.id,{dept:type==='离职'?'':dept,row:r})
    }
    const byId=grouped(reports,r=>r.id)
    for(const [id,{dept,row}] of current){
      if(dept&&!byId.has(id))issue('人员漏报',row,cutoff,dept,'未报')
    }
    for(const [id,group] of byId){
      const entry=current.get(id)
      for(const [i,r] of group.entries()){
        const actual=r.get('部门')
        if(i)issue('人员重复',r,cutoff,'唯一报送',actual,group[0])
        if(!entry)issue('名册外人员',r,cutoff,'不在名册',actual)
        else if(!entry.dept)issue('离职仍报',r,cutoff,'已离职',actual,entry.row)
        else{
          const person=people.get(id)!
          if(actual!==entry.dept)issue('部门不符',r,cutoff,entry.dept,actual,entry.row)
          if(r.get('姓名')!==person.get('姓名'))issue('姓名不符',r,cutoff,person.get('姓名'),r.get('姓名'),person)
        }
      }
    }
    finish(cutoff,reports.length,'期初 '+people.size+' 人，应报 '+[...current.values()].filter(x=>x.dept).length+' 人')
  }
  if(batch.has('每日考勤')||batch.has('请假出差')){
    section='考勤审批'
    const days=need('每日考勤'),requests=need('请假出差')
    const key=(r:Row)=>JSON.stringify([r.id,date(r,'日期')])
    const daily=grouped(days,key),approvals=grouped(requests,key)
    for(const k of new Set([...daily.keys(),...approvals.keys()])){
      const records=daily.get(k)??[],forms=approvals.get(k)??[]
      const r=records[0]??forms[0],day=r.get('日期')
      if(!people.has(r.id)){
        issue('名册外人员',r,day,'在册','未匹配')
        continue
      }
      const approved=forms.filter(f=>f.get('审批状态')==='已批准')
      const state=records[0]?.get('出勤状态')??''
      const type=approved[0]?.get('类型')
      for(const f of forms){
        if(!['出差','请假'].includes(f.get('类型'))||!['已批准','审批中','已驳回','已撤回'].includes(f.get('审批状态')))
          throw Error(f.ref+' 请核实类型和审批状态。')
      }
      if(records.length>1||approved.length>1){
        for(const extra of records.slice(1))issue('考勤重复',extra,day,state,extra.get('出勤状态'),r)
        for(const extra of approved.slice(1))issue('审批冲突',extra,day,type,extra.get('类型'),approved[0])
      }else if(approved.length){
        if(!records.length)issue('缺考勤记录',approved[0],day,type,'未报')
        else if(type!==state)issue('考勤与审批不符',r,day,type,state,approved[0])
      }else if(state==='请假'||state==='出差'){
        const pending=forms.find(f=>f.get('审批状态')==='审批中')
        issue(pending?'审批中':forms.length?'未获批准':'无审批记录',r,day,state,forms.map(f=>f.get('审批状态')).join('、')||'未报',pending??forms[0])
      }else if(records.length&&!['正常','休息','迟到','早退'].includes(state)){
        issue(state==='缺卡'?'缺卡待核':'考勤状态待核',r,day,'核实记录',state)
      }else if(forms.some(f=>f.get('审批状态')==='审批中')){
        issue('审批中',forms.find(f=>f.get('审批状态')==='审批中')!,day,'待审批',state,records[0])
      }
    }
    finish('按工号和日期',days.length,'考勤 '+days.length+' 条，审批 '+requests.length+' 条')
  }
  if(batch.has('应训清单')||batch.has('培训记录')){
    section='年度培训'
    const plan=need('应训清单'),actual=need('培训记录')
    const year=plan[0]?.get('年度')
    if(!year||!/^\d{4}$/.test(year))throw Error('请提供有明确年度的应训清单。')
    const key=(r:Row)=>{
      if(r.get('年度')!==year||!r.get('课程编号'))throw Error(r.ref+' 请核对年度和课程编号。')
      return JSON.stringify([r.id,r.get('课程编号')])
    }
    const assigned=grouped(plan,key),reported=grouped(actual,key)
    const byPerson=grouped(plan,r=>r.id)
    const counts=new Map<string,{done:number;sent:number}>()
    for(const [id,rows] of byPerson){
      if(!people.has(id))throw Error(rows[0].ref+' 应训人员不在花名册。')
      counts.set(id,{done:0,sent:0})
    }
    for(const [k,rows] of reported){
      if(assigned.has(k))counts.get(rows[0].id)!.sent++
      else for(const r of rows)issue('计划外报课',r,r.get('课程编号'),'不在清单',r.get('培训状态'))
    }
    for(const [k,rows] of assigned){
      const [p]=rows,course=p.get('课程编号')
      if(rows.length>1)throw Error(rows[1].ref+' 应训记录重复。')
      const stats=counts.get(p.id)!
      const reports=reported.get(k)
      if(!reports)issue(stats.sent?'漏报课程':'整人未报',p,course,'应训','未报')
      else if(reports.length>1){
        for(const r of reports.slice(1))issue('重复报课',r,course,'唯一报送',r.get('培训状态'),reports[0])
      }else{
        const r=reports[0],state=r.get('培训状态')
        if(state==='已完成')stats.done++
        else issue(state==='已取消'?'取消待核':['进行中','未开始'].includes(state)?'未完成':'状态待核',r,course,'已完成',state,p)
      }
    }
    let absent=0,complete=0,partial=0
    for(const [id,{sent,done}] of counts){
      const n=byPerson.get(id)!.length
      if(!sent)absent++
      else if(sent<n)partial++
      if(done===n)complete++
      coverage.push([id,people.get(id)!.get('姓名'),year,n,sent,n-sent,done,!sent?'整人未报':done===n?'全部完成':sent<n?'漏报课程':'需跟进'])
    }
    finish(year,plan.length,'应训 '+counts.size+' 人，全部完成 '+complete+' 人，整人未报 '+absent+' 人，部分漏报 '+partial+' 人')
  }
  if(!summary.length)throw Error('请同时提供部门报送、考勤审批或年度培训材料。')
  const plans=write?[
    resultTable('人力核查',['核查项目','范围','报送行或应训项','待核项','统计口径'],summary),
    resultTable('待核明细',['核查项目','原因','工号','日期或课程','核对依据','实际记录','来源文件 · 表 · 行','对照文件 · 表 · 行'],details),
    ...(coverage.length?[resultTable('培训覆盖',['工号','姓名','年度','应训课数','已报课数','漏报课数','完成课数','核查结果'],coverage)]:[]),
  ]:[]
  if(write){
    plans[0].columnWidths.push({startColumn:4,endColumn:4,width:420})
    plans[1].columnWidths.push({startColumn:6,endColumn:7,width:330})
  }
  return {message:lines.join('\n')+'。仅供人工复核。',plans}
}
