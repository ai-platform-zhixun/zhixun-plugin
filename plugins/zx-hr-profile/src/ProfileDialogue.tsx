import { deriveStructure } from './structure-review'
import { useEffect, useRef, useState } from 'react'
import { I } from './Charts'
import { PortraitConversation, PortraitTurn } from './PortraitConversation'
import { appendTurn, chatReply, type Turn } from './portrait-chat'
import { ChatQuestions } from './ChatQuestions'
import { Loading } from './Loading'
import { organizationReply, type FocusProfile } from './focus-reading'
import { employeeAnswer, leaderQuestions, type EmployeeReading } from './employee-reading'
import brand from './brand.png'

function answer(p:FocusProfile,person:boolean,question:string,tab:number,year?:number,reading?:EmployeeReading){
  const simple=chatReply(question,undefined,true)
  if(simple)return simple
  if(!person)return organizationReply(p,question,tab,year)
  if(reading)return employeeAnswer(reading,question,tab)
  const terms=[/基本|学历|身份|岗位/,/经历|历练|背景/,/能力|专业|胜任|技能/,/风格|性格|偏好/,/成就|成果|贡献/,/工作投入|工时|出差|加班/,/敬业|体验/]
  const index=terms.findIndex(re=>re.test(question))
  const exact=p.sections.find(s=>question.includes(s.title))
  const match=exact??p.sections[index>=0?index:Math.max(0,tab-1)]
  return [match?.heading,match?.detail].filter((s):s is string=>!!s)
}

type Pending={turn:Turn;index:number}
export function ProfileDialogue({p,tab,person,open,close,when,year,reading}:{
  reading?:EmployeeReading
  p:FocusProfile;tab:number;person:boolean;open:boolean;close:()=>void;when:string;year?:number
}){
  const [turns,save]=useState<Turn[]>([])
  const [draft,edit]=useState('')
  const [pending,run]=useState<Pending>()
  const panel=useRef<HTMLElement>(null),log=useRef<HTMLDivElement>(null)
  const id=useRef(0)
  const follow=useRef(true)
  function focus(){
    panel.current?.querySelector<HTMLElement>('textarea,[contenteditable=true]')?.focus()
  }
  useEffect(()=>{if(open)focus()},[open])
  function ask(text:string){
    const question=text.trim()
    if(!question||pending)return
    const reply=answer(p,person,question,tab,year,reading)
    const turn={question,lines:reply.length?reply:['当前画像没有足够的记录。'],info:{id:++id.current,started:Date.now()}}
    edit('')
    follow.current=true
    run({turn,index:0})
    focus()
  }
  function finish({turn,index}:Pending,stopped=false){
    const lines=stopped?[...turn.lines.slice(0,index),'已停止生成']:turn.lines
    save(old=>appendTurn(old,{...turn,lines,info:{...turn.info!,ended:Date.now(),interrupted:stopped}},false))
    run(undefined)
  }
  useEffect(()=>{
    if(!pending)return
    const {turn,index}=pending
    const timer=window.setTimeout(()=>{
      if(index+1>=turn.lines.length)finish(pending)
      else run({turn,index:index+1})
    },index===0?430:270)
    return ()=>window.clearTimeout(timer)
  },[pending])
  useEffect(()=>{
    if(open&&follow.current&&log.current)log.current.scrollTop=log.current.scrollHeight
  },[turns,pending,open])
  const choices=person?[...(reading?leaderQuestions:[]),...p.sections.map(s=>s.title+'怎么样？')]:[
    ...(p.insights&&deriveStructure(p.insights)?.scenario?['不增编，如何补强中级力量？']:[]),
    '哪些岗位还没有人员？','哪些岗位缺编或超编？','人员配置有哪些问题？','哪些岗位负荷集中？','重点工作进展如何？',
    ...(p.sections[1].tables.some(t=>t.title==='年度规划')?['2027 年岗位规划有什么变化？']:[]),
    ...(p.insights?.team.staffing?['各职级比例如何？','管理岗比例和副职配置如何？','在册和实际在岗各多少人？']:[]),
    '年龄梯队有什么特点？',
  ]
  const transcript=pending?[...turns,{...pending.turn,lines:pending.turn.lines.slice(0,pending.index)}]:turns
  if(!open)return null
  return <aside className="hr-rail ai-panel ix-chat pf-chat" ref={panel} aria-label="画像对话"
    onKeyDown={e=>{if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();if(pending)finish(pending,true);else close()}}}>
    <div className="ai-panel-header">
      <div className="ai-panel-title"><img src={brand} width={23} alt=""/>智询</div>
      <div className="ai-panel-header-actions">
        <button className="ai-header-btn" type="button" aria-label="新建对话" disabled={!!pending}
          onClick={()=>{save([]);edit('');follow.current=true;focus()}}><I k="newChat"/></button>
        <button className="ai-header-btn" type="button" aria-label="收起智询" onClick={close}><I k="closePane"/></button>
      </div>
    </div>
    <small>{p.title}{when&&' · '+when}</small>
    <PortraitConversation native draft={draft} edit={edit} placeholder="输入当前画像的问题" busy={!!pending}
      submit={()=>ask(draft)} cancel={()=>{if(pending)finish(pending,true)}}
      tools={<div className="hr-chat-tools"><span title={p.title}>{p.title}</span></div>}>
      <div className="hr-transcript"><div ref={log} className="hr-chat" role="log" aria-label="画像会话"
        data-conversation-scroll="" data-conversation={!!transcript.length}
        onScroll={e=>{const box=e.currentTarget;follow.current=box.scrollHeight-box.scrollTop-box.clientHeight<40}}>
        <div className="hr-messages">
          {transcript.map(({question,lines,info},i)=>{
            const live=!!pending&&i===turns.length
            return <PortraitTurn key={info?.id} info={info} question={question} lines={lines} running={live} historical={i<transcript.length-1}>
              <div className="hw-chat past-turn"><p>{question}</p><b><img src={brand} width={20} alt=""/>智询</b>
                {lines.map((line,index)=><p key={index}>{line}</p>)}
              </div>
            </PortraitTurn>
          })}
          {pending?.index===0&&<Loading inline/>}
          {!pending&&<ChatQuestions turn={turns.at(-1)?.info?.id}>
            <div className="hw-suggestions ix-prompts">{choices.map(q=>
              <button key={q} onClick={()=>ask(q)}>{q}<I k="right" s={14}/></button>)}</div>
          </ChatQuestions>}
        </div>
      </div></div>
    </PortraitConversation>
  </aside>
}
