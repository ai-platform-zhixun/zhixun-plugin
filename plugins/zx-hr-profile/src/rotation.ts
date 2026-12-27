import type {Data} from './analysis'
import type {Reading} from './executive-reading'
import type {Row} from './layered-cache'
import {rows} from './layered-model.ts'
import {scopeRelease} from './review360.ts'

export const dayLabel=(date:unknown)=>String(date??'').replace(/^(\d{4})-0?(\d+)-0?(\d+)$/,'$1 年 $2 月 $3 日')
const sum=(list:Row[],k:string)=>list.reduce((n,row)=>n+Number(row[k]??0),0)
export function counts(list:Row[]){
  const plan=sum(list,'计划'),defined=sum(list,'已定')
  return {plan,defined,open:plan-defined,done:sum(list,'生效'),times:sum(list,'次数'),exchange:sum(list,'交流'),
    overlap:sum(list,'重合'),soon:sum(list.filter(r=>String(r.日期)<='2027-03-31'),'计划')}
}
function career(data:Data){
  const k=data.person?.关键历练
  const jobs=rows(k?.任职详情).filter(v=>v.任职类型==='主要任职')
  return rows(k?.异动).filter(e=>e.原因==='轮岗'&&e.生效日).map(e=>{
    const day=String(e.生效日),current=jobs.find(v=>v.开始===day)
    const from=jobs.find(v=>v.计至&&String(v.计至)<day&&
      Date.parse(day)-Date.parse(String(v.计至))===86400000)
    const post=(v:Row)=>[v.部门,v.岗位].filter(Boolean).join(' · ')
    return {day,move:current?(from?post(from)+' → ':'转入 ')+post(current):'轮岗生效，未登记具体去向'}
  }).sort((a,b)=>b.day.localeCompare(a.day))
}
export function rotationReading(x:Data){
  const list=x.facts?.rotation
  if((x as Data&{release?:string}).release!==scopeRelease||x.tags?.length||!Array.isArray(list))return
  const totals=counts(list)
  const {plan,defined,done,times,open,overlap,exchange,soon}=totals
  const history=career(x)
  const first=list.find(v=>v.计划)
  let summary='',context='',next='',label='',question='',route=''
  let meaning:'事实'|'达标'|'关注'='事实'
  if(x.person){
    const latest=history[0]
    question=first?'何时轮岗，原来的工作由谁接手？':'有过哪些轮岗，去了什么岗位？'
    context=latest?'有 '+history.length+' 次轮岗记录，最近一次在 '+dayLabel(latest.day)+'。'+latest.move+'。':'尚无已生效的轮岗记录。'
    if(first){
      const date=String(first.日期)
      label=first.交流?'交流到岗':Number(date.slice(5,7))+'月计划轮岗'
      route=String(first.方向)
      summary='计划 '+dayLabel(date)+' 转至'+route+'。'+(defined?'原岗已明确接手人。':'原岗接手人待定。')
      next=String(first.交接||(defined?'轮岗前由两人共同完成一次交接，列清尚未办结的事项。':'先确定接手人，逐项移交未完成的工作。'))
      meaning=defined?'事实':'关注'
    }else{
      summary=latest?context:'暂无轮岗记录，也没有已登记的轮岗计划。'
      context=latest?'到 2027 年底暂无下一次轮岗安排。':''
      label=latest?(done?'年内已轮岗':history.length+'次轮岗经历'):''
      if(done){
        const task=rows(x.person.成就信息?.个人贡献).find(v=>String(v.日期)>=String(latest?.day??''))
        if(task)next='到岗后承担“'+task.事项+'”，'+task.进展+'。'
      }
    }
  }else{
    question='已轮岗多少人？哪些岗位还没人接手？'
    label=open?open+'人待交接':plan?plan+'人计划轮岗':done?'年内轮岗'+done+'人':''
    meaning=open?'关注':'事实'
    const active=done?'年内已有 '+done+' 人轮岗'+(times!==done?'，共 '+times+' 次':'')+'。':'年内暂无正式轮岗。'
    const upcoming=plan?'到 2027 年底计划轮岗 '+plan+' 人，'+(open?open+' 人尚未明确接手人。':'均已明确接手人。'):'到 2027 年底暂无轮岗计划。'
    summary=active+upcoming
    context=(plan?'明年一季度安排 '+soon+' 人。':'')+(overlap?overlap+' 人同时列入退休计划，需在轮岗或退休前完成交接，以较早的日期为准。':'')
    const waiting=list.filter(v=>v.姓名&&v.计划&&!v.已定)
    if(waiting.length){
      const first=waiting[0]
      next=(waiting.length>1?waiting.map(v=>v.姓名).join('、')+'的原岗待交接。':'')+first.姓名+'计划 '+dayLabel(first.日期)+' 轮岗，'+(first.交接||'需先确定接手人。')
    }else if(open){
      const byTeam=new Map<string,number>()
      for(const row of list){
        const name=String((x.path.length?row.部门:row.单位)||'未登记部门')
        byTeam.set(name,(byTeam.get(name)??0)+Number(row.计划)-Number(row.已定))
      }
      const [team,n]=[...byTeam.entries()].sort((a,b)=>b[1]-a[1])[0]
      next=team+'有 '+n+' 人尚未明确原岗接手人。'
    }
    if(exchange&&x.path.length===2){
      const arrival=list.find(row=>row.交流)!
      context=arrival.姓名+'已于 11 月到灾备保障组交流，正式轮岗日期为 '+dayLabel(arrival.日期)+'，已计入计划。'+context
    }
  }
  const detail=history.slice(1).map(v=>dayLabel(v.day)+'　'+v.move)
  const answer=[summary,context,next,...detail].filter(Boolean).join(' ')
  return {...totals,history,list,label,meaning,summary,context,next,question,answer,route}
}

export type Rotation=NonNullable<ReturnType<typeof rotationReading>>
export function withRotation(r:Reading,x:Data):Reading{
  const v=rotationReading(x),d=r.dimensions[1]
  if(!v||!d)return r
  r.rotation=v
  r.questions=[...r.questions,[v.question,v.answer]]
  if(!v.label)return r
  const personal=!!x.person
  const note=personal?v.summary:'至 2027 年底计划轮岗 '+v.plan+' 人'+(v.open?'，其中 '+v.open+' 人尚未明确原岗接手人。':'。')
  const updated={...d,tags:[...new Set([...d.tags,v.label])],
    proof:[...d.proof,'轮岗安排 · '+v.answer]}
  if(personal||v.plan>0){
    updated.summary=d.summary.replace(/明年底前计划轮岗 \d+ 人。/,'')+note
  }
  r.dimensions=r.dimensions.map((row,i)=>i===1?updated:row)
  if(v.open&&(personal||!r.scenarioId))r.tags=[...new Set([...r.tags,v.label])]
  return r
}
