import {confirmedDetails} from './skills/committee-minutes/scripts/confirmation.ts'
import type {Material,Passage} from './word-evidence.ts'

type Decision={topic:string;source:Passage;text:string;correction?:Passage;conflict?:boolean}
const summary=/^主持人(?:总结|小结)[：:\s]+/
const decision=/^([^，。；\s]{2,40}?)(?:本次会议|本次)?((?:仅同意|原则上同意|不同意|同意|暂缓|否决|不通过|不予批准|暂不同意|仅可)[^！？\n]{0,300}。)$/

function statements(record:Material){
  const header=record.pieces[0]?.text??''
  const oral=/^(.{2,40}?)(?:录音整理|会议转录|现场速记|会议记录).*?[。；，\s]([\p{Script=Han}]{2,5})主持[。；，\s]/u.exec(header)
  const results:Decision[]=[]
  for(const source of record.pieces){
    if(summary.test(source.text)){
      const match=decision.exec(source.text.replace(summary,''))
      if(match)results.push({source,topic:match[1],text:match[2]})
      continue
    }
    if(!oral||!source.text.startsWith(oral[2]+'：'))continue
    // Only the named chair's explicit final statement can supersede conversational assent.
    const final=/(?:最后就这么定|最终决定|最后决定)[，：:]\s*([^。]*(?:不通过|否决|不同意|暂缓)[^。]*。)/.exec(source.text)
    if(final&&!/收回|撤回|更正/.test(source.text.slice(final.index+final[0].length)))
      results.push({source,topic:oral[1],text:final[1]})
  }
  return results
}

function corrected(item:Decision,changes:Material[]):Decision{
  if(!changes.length)return item
  const related=changes.filter(m=>m.pieces[0]?.text.includes(item.topic))
  if(!related.length&&changes.every(m=>/^.+(?:会后)?勘误单/.test(m.pieces[0]?.text)))return item
  const [header,...lines]=related[0]?.pieces??[]
  const approved=related.length===1&&/(?:^|[，,（(。\s])(?:已由主持人核准|经主持人核准|主持人已核准)[，,。)）\s]/.test(header.text)&&/替代原记录/.test(header.text)
  if(approved){
    for(const correction of lines){
      const match=/原记录“([^”]+)”中“(\d+\s*[^”\d]+)”系听录错误，更正为“(\d+\s*[^”\d]+)”/.exec(correction.text)
      if(!match)continue
      const [,quote,old,value]=match
      const unit=(s:string)=>s.replace(/^\d+\s*/,'')
      if(unit(old)===unit(value)&&item.text.split(quote).length===2&&quote.split(old).length===2)
        return {...item,correction,text:item.text.replace(quote,quote.replace(old,value))}
    }
  }
  return {...item,conflict:true}
}

// A numbered transcript can cover business outside this application. Retain
// original passage IDs, and leave unnumbered records and ordinary Q&A intact.
export function minutesSourceScope(items:Material[]){
  const titles=items.filter(m=>m.purpose==='申请').map(m=>m.pieces[0]?.text??'')
  const excluded=new Set<string>()
  if(!titles.length)return {items,excluded}
  const scoped=items.map(m=>{
    if(m.purpose!=='会议记录')return m
    const headings=m.pieces.map(p=>/(?:^|本次会议)第[一二三四五六七八九十百零0-9]+议题[：:、\s]+([^，。；\s]{2,60})/.exec(p.text)?.[1])
    const names=new Set(headings.filter((name):name is string=>!!name))
    if(!names.size)return m
    let include=true
    const pieces=m.pieces.filter((_,i)=>{
      const heading=headings[i]
      if(heading){
        let prefix=heading.slice(0,2)
        while(prefix.length<heading.length&&[...names].some(name=>name!==heading&&name.startsWith(prefix)))
          prefix=heading.slice(0,prefix.length+1)
        include=titles.some(t=>t.includes(prefix))
        if(!include)excluded.add(prefix)
      }
      return include
    })
    return {...m,pieces}
  })
  return {items:scoped,excluded}
}

// The decision and any assignment are copied from the same chair passage.
// Never substitute the applicant for an unspecified executor.
export function applicationSubject(title:string){
  return title.replace(/^关于/,'').split(/(?:的)?(?:上会报告|申请报告|申请(?=[（(。]|$)|会议材料)/)[0].replace(/的$/,'')
}

export function meetingFacts(items:Material[]){
  const applications=items.filter(m=>m.purpose==='申请')
  const corrections=items.filter(m=>m.purpose==='勘误')
  const scoped=minutesSourceScope(items)
  const records=scoped.items.filter(m=>m.purpose==='会议记录')
  const subjects=applications.map(m=>m.pieces[0]?.text??'')
  const candidates=records.flatMap(statements).filter(d=>!subjects.length||subjects.some(s=>s.includes(d.topic)))
  const counts=new Map<string,number>()
  for(const {topic} of candidates)counts.set(topic,(counts.get(topic)??0)+1)
  const decisions=candidates.map(d=>counts.get(d.topic)!>1
    ?{...d,conflict:true}:corrected(d,corrections))
  const subjectsByTitle=subjects.flatMap(title=>applicationSubject(title).split(/[、及]/))
  const topics=[...new Set([...subjectsByTitle,...decisions.map(d=>d.topic)])]
    .filter(t=>t.length>=2&&!decisions.some(d=>d.topic!==t&&t.startsWith(d.topic)))
  return {applications,decisions,topics,excluded:scoped.excluded}
}

// Resolve an abbreviation only if its prefix identifies one agenda unambiguously.
export function namedTopics(topics:string[],text:string){
  const exact=topics.filter(topic=>text.includes(topic))
  if(exact.length)return exact
  return topics.filter(topic=>{
    const prefix=topic.slice(0,2)
    return text.includes(prefix)&&topics.filter(t=>t.startsWith(prefix)).length===1
  })
}

export function minutesReview(items:Material[],slots:Record<string,unknown>){
  const {applications,decisions,topics}=meetingFacts(items)
  const {values,conflicts}=confirmedDetails(items,topics)
  const note=[]
  for(const key of values.keys())if(slots[key]){
    if(key==='主持人'&&Array.isArray(slots[key])&&slots[key].length!==2)note.push('主持人两处未同时留空，请人工核对。')
    else note.push(key+'空位可补，依据经办人确认单。')
  }
  for(const key of conflicts)if(slots[key])note.push(key+'值无效或存在冲突，请核实。')
  const title=applications[0]?.pieces[0]
  if(slots.议题&&applications.length===1&&title)note.push('议题空位可补，依据申请'+title.location+'的标题“'+title.text+'”。')
  if(slots.会议日期&&!values.has('会议日期')&&!conflicts.has('会议日期')&&!items.some(m=>m.purpose!=='范例'&&m.pieces.some(p=>/会议日期|开会时间|(?:召开|举行).*会议|年\d{1,2}月\d{1,2}日.{0,12}(?:召开|举行)/.test(p.text))))
    note.push('会议日期空位缺少依据，勿从办理期限或申请日期推算。')
  if(slots.会议结论及意见&&decisions.some(d=>d.conflict))note.push('会议结论及意见存在冲突，请核实最终记录。')
  return note.join('\n')
}
