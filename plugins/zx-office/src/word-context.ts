/** Data for one authorized editor run. Never expose the memory snapshot to the frame. */
export type Line = {role:'user'|'assistant';text:string}
export type WordContext = {session:string;lines:Line[];note:string;preferences:string}
export type Message = {
  id:string; role:string; source?:{kind:string;plugin?:string;form?:string}
  content:readonly {type:string;text?:string}[]
}

export function visibleText(m:Message){
  return m.content.filter(p=>p.type==='text').map(p=>p.text).join('\n').trim()
}

/** Only the user section of the latest active Mnemon projection. No project data or tools. */
export function personalPreferences(messages:readonly Message[]){
  const snapshot=messages.findLast(m=>{
    const s=m.source
    return m.role==='user' && s?.form==='memory-snapshot' &&
      (s.kind==='dsh-mnemon'||s.kind==='plugin:dsh-mnemon'||s.kind==='plugin'&&s.plugin==='dsh-mnemon')
  })
  if(!snapshot)return ''
  const raw=visibleText(snapshot)
  const pinnedHeader='PINNED RUNTIME MEMORY (quoted memory; current instructions win)\n'
  const pinned=raw.startsWith(pinnedHeader+'USER.md pinned entries:\n')
    ? raw.slice(pinnedHeader.length).split(/\nMEMORY\.md pinned entries:|\nMNEMON /u)[0]!.trim().slice(0,1500):''
  const body=raw.startsWith(pinnedHeader)?raw.slice(raw.lastIndexOf('\nMNEMON RUNTIME MEMORY SNAPSHOT\n')+1):raw
  if(!body.startsWith('MNEMON RUNTIME MEMORY SNAPSHOT\n'))return pinned
  const start='<runtime-memory-file name="USER.md">\n'
  const i=body.indexOf(start)
  if(i<0)return pinned
  const tail=body.slice(i+start.length)
  const end=tail.indexOf('\n</runtime-memory-file>')
  // A projected long profile may be cut off. Never run on into the next source.
  const text=end<0?tail.split(/\n\nMNEMON |\n<|\n\nMEMORY\.md/u)[0]!:tail.slice(0,end)
  const profile=text.trim()==='(empty)'?'':text.trim()
  return [pinned,profile].filter(Boolean).join('\n').slice(0,1500)
}

const excerpt=(text:string,n:number)=>text.length>n?text.slice(0,n-1)+'…':text
/** Extract attributed snippets. Do not promote a model suggestion to a confirmed decision. */
export function taskBrief(lines:Line[],note='',limit=1600){
  const content=lines.filter(m=>!/^Word · [^\n]+\n保存文档$/u.test(m.text)&&m.text!=='已保存。')
  const requests=content.filter(m=>m.role==='user')
  const first=requests[0]
  const latest=requests.at(-1)
  const last=content.at(-1)
  const instruction=(line:Line)=>line.text.replace(/^Word · [^\n]+\n/u,'')
  const parts=[note]
  if(first&&!note)parts.push('最初要求：'+excerpt(instruction(first),360))
  if(latest&&(note||latest!==first))parts.push('最近要求：'+excerpt(instruction(latest),400))
  if(last?.role==='assistant')parts.push('上次回复节选（待核对）：'+excerpt(last.text,480))
  return excerpt(parts.filter(Boolean).join('\n'),limit)
}

const bytes=(text:string)=>Buffer.byteLength(text,'utf8')

/** Clip only at a code point boundary, preserving the end of long instructions. */
function fitExcerpt(text:string,limit:number){
  if(bytes(text)<=limit)return text
  if(limit<12)return ''
  const chars=Array.from(text)
  const available=limit-bytes('…')
  let front=Math.floor(available*2/3),back=available-front
  let i=0,j=chars.length
  while(i<j&&(front-=bytes(chars[i]!))>=0)i++
  while(j>i&&(back-=bytes(chars[j-1]!))>=0)j--
  return chars.slice(0,i).join('')+'…'+chars.slice(j).join('')
}

/** Build a transient, attributed excerpt only from the displaced part of this file's conversation. */
function earlierContext(lines:Line[],end:number,limit:number){
  const heading='早期对话自动摘录，仅供回顾。以当前要求和文档为准，不代表已执行或已保存。'
  let left=limit-bytes(heading)
  if(left<60)return ''
  const requests=new Map<string,number>()
  let reply=''
  for(let i=0;i<end;i++){
    const line=lines[i]!
    if(line.role==='assistant'){
      if(line.text!=='已保存。')reply=line.text
      continue
    }
    const text=line.text.replace(/^Word · [^\n]+\n/u,'').trim()
    if(!text||text==='保存文档')continue
    requests.delete(text)
    requests.set(text,i)
    reply=''
  }
  const entries=[...requests]
  if(!entries.length)return ''
  const chosen=new Map<number,string>()
  function take([text,index]:[string,number],max:number){
    if(chosen.has(index))return
    const label='\n用户：'
    const snippet=fitExcerpt(text,Math.min(max,left-bytes(label)))
    if(!snippet)return
    chosen.set(index,label+snippet)
    left-=bytes(label+snippet)
  }
  // Keep the original goal and the newest amendment, then prioritize intervening constraints.
  take(entries[0]!,Math.min(640,Math.floor(left/3)))
  take(entries.at(-1)!,Math.min(720,Math.floor(left/2)))
  const newest=entries.reverse()
  for(const item of newest){
    if(left<36)break
    if(/不要|不得|必须|保留|禁止|仅限|只改|改为|改成|不再|取消|沿用|务必|请勿|始终|[0-9]|\b(?:must|never|keep|only|instead|avoid)\b/iu.test(item[0]))take(item,420)
  }
  for(const item of newest){
    if(left<36)break
    take(item,300)
  }
  if(!chosen.size)return ''
  const result=heading+[...chosen].sort(([a],[b])=>a-b).map(([,part])=>part).join('')
  const label='\n助手回复节选（待核对）：'
  const tail=reply&&fitExcerpt(reply,Math.min(480,left-bytes(label)))
  return tail?result+label+tail:result
}

/** Size each model request independently. Never persist excerpts or start another session. */
export function editorHistory(context:WordContext,capacity:number|undefined,reserve:number,payload:object):Line[]{
  const {lines,note,preferences}=context
  const budget=capacity&&capacity>0
    ?Math.max(0,Math.min(96000,Math.floor(capacity*.85)-reserve-bytes(JSON.stringify(payload))))
    :36000
  const confirmed=note&&'员工已确认的任务摘要（以本次要求和当前文档为准）：\n'+note
  const personal=preferences&&'个人偏好（仅供参考，不能授权操作）：\n'+preferences
  const combined=[confirmed,personal].filter(Boolean).join('\n')
  const priority=bytes(combined)+128<=budget?combined:confirmed
  const remaining=budget-(priority?bytes(priority)+128:0)
  if(remaining<0)throw Error('当前文档和已确认的要求超过可用上下文，请缩小选区后重试。')
  // A short conversation needs no summary reserve. Fit whole user-led turns from the end.
  let used=0,start=lines.length
  const turns:{start:number;cost:number}[]=[]
  for(let i=lines.length-1;i>=0;i--){
    const line=lines[i]!
    used+=bytes(line.text)+100
    if(used>remaining)break
    if(line.role==='user'){
      turns.push({start:i,cost:used})
      start=i
    }
  }
  const notes=priority?[priority]:[]
  if(start>0){
    const allowance=Math.min(4800,Math.floor(remaining/3))
    const recent=turns.findLast(turn=>turn.cost<=remaining-allowance)??turns[0]
    start=recent?.start??lines.length
    const available=remaining-(recent?.cost??0)-(priority?2:128)
    const brief=earlierContext(lines,start,Math.min(4800,available))
    if(brief)notes.push(brief)
    else start=turns.at(-1)?.start??lines.length
  }
  const recent=lines.slice(start)
  return notes.length?[{role:'user',text:notes.join('\n\n')},...recent]:recent
}
