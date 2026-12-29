import { OrganizationQuestions } from './ProfileQuestions'
import { resolveOrg, evidenceQuestion, adviceQuestion, type OrgReview } from './organization-review'
import { peerAnswer, type Peer, type Benchmark } from './peer-insights'
import { deriveStructure } from './structure-review'
import { Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { I } from './Charts'
import { PortraitConversation, PortraitTurn } from './PortraitConversation'
import { appendTurn, chatReply, type Turn } from './portrait-chat'
import { ChatQuestions } from './ChatQuestions'
import { Loading } from './Loading'
import { organizationReply, type FocusProfile } from './focus-reading'
import type { EmployeeReading } from './employee-reading'
import { employeeReview, questionGroups, type EmployeeReview } from './employee-review'
import { playDemo } from './demo-playback'
import brand from './brand.png'

function answer(p:FocusProfile & {peers?:Peer[];refData?:Benchmark},person:boolean,question:string,tab:number,year?:number){
  if(!person&&p.peers)return peerAnswer(p.peers,question,tab,p.refData)
  if(!person)return organizationReply(p,question,tab,year)
  const terms=[/基本|学历|身份|岗位/,/经历|历练|背景/,/能力|专业|胜任|技能/,/风格|性格|偏好/,/成就|成果|贡献/,/工作投入|工时|出差|加班/,/敬业|体验/]
  const index=terms.findIndex(re=>re.test(question))
  const exact=p.sections.find(s=>question.includes(s.title))
  const match=exact??p.sections[index>=0?index:Math.max(0,tab-1)]
  return [match?.heading,match?.detail].filter((s):s is string=>!!s)
}

export type EmployeeCanvas={request?:{question:string;owner:string;lines?:string[]};complete?:EmployeeReview;pending?:EmployeeReview;scope?:string;org?:OrgReview;preparing?:OrgReview}
type Entry=Turn&{view?:EmployeeReview;org?:OrgReview}
type Pending={turn:Entry;index:number}

function Recommendations({ask,previous}:{ask:(q:string)=>void;previous?:EmployeeReview}){
  const [group,select]=useState(()=>Math.max(0,questionGroups.findIndex(g=>g.items.some(q=>q.key===previous?.key))))
  return <section className="ep-prompts" aria-label="员工推荐问题">
    {!previous&&<h3>推荐问题</h3>}
    <div role="group" aria-label="用人决策">
      {questionGroups.map(({name},i)=><button type="button" key={name} aria-pressed={group===i} onClick={()=>select(i)}>{name}</button>)}
    </div>
    <div className="hw-suggestions ix-prompts">
      {questionGroups[group].items.filter(p=>p.question!==previous?.question).map(p=>
        <button type="button" key={p.key} onClick={()=>ask(p.question)}>{p.question}<I k="right" s={14}/></button>)}
    </div>
  </section>
}

export function ProfileDialogue({p,scope,tab,person,open,close,when,year,reading,canvas,display}:{
  scope:string;reading?:EmployeeReading
  canvas:EmployeeCanvas;display:Dispatch<SetStateAction<EmployeeCanvas>>
  p:FocusProfile & {peers?:Peer[];refData?:Benchmark};tab:number;person:boolean;open:boolean;close:()=>void;when:string;year?:number
}){
  const [turns,save]=useState<Entry[]>([])
  const [partial,stream]=useState('')
  const [draft,edit]=useState('')
  const [pending,run]=useState<Pending>()
  const panel=useRef<HTMLElement>(null),log=useRef<HTMLDivElement>(null)
  const id=useRef(0)
  const follow=useRef(true)
  const previous=canvas.complete??turns.slice().reverse().find(t=>t.view)?.view
  const topics=useContext(OrganizationQuestions)??[]
  const prior=canvas.org??turns.slice().reverse().find(t=>t.org)?.org
  function focus(){
    panel.current?.querySelector<HTMLElement>('textarea,[contenteditable=true]')?.focus()
  }
  useEffect(()=>{if(open)focus()},[open])
  function ask(text:string,context?:string[]){
    const question=text.trim()
    if(!question||pending)return
    const simple=chatReply(question,undefined,true)
    const view=reading&&!simple?employeeReview(reading,question,previous,tab):undefined
    const org=!person&&!simple?resolveOrg(question,topics,prior):undefined
    const explanation=org&&(org.table?[org.title,org.analysis,'右侧列出了本次判断的对照数据。']:
      question===adviceQuestion?[org.advice,org.analysis]:[...new Set([org.title,org.analysis,org.advice])])
    const reply=context??simple??view?.lines??explanation??(reading?
      ['当前仅分析这位员工的履职和人员配置。请从下方推荐问题继续。']:answer(p,person,question,tab,year))
    const turn={question,view,org,lines:reply.length?reply:['当前画像没有足够的记录。'],info:{id:++id.current,started:Date.now()}}
    if(org)display(old=>({...old,scope,preparing:org}))
    else if(!person)display({})
    if(view)display(old=>({...old,pending:view}))
    edit('')
    follow.current=true
    run({turn,index:0})
    focus()
  }
  const consumed=useRef<EmployeeCanvas['request']>(undefined)
  useEffect(()=>{
    const request=canvas.request
    if(!open||!request||request===consumed.current||request.owner!==(person?reading?.member.id:scope)||pending)return
    consumed.current=request
    display(old=>({...old,request:undefined}))
    ask(request.question,request.lines)
  },[open,canvas.request,reading?.member.id,pending,person,scope])
  function finish({turn,index}:Pending,stopped=false){
    const lines=stopped?[...(partial?partial.split('\n'):turn.lines.slice(0,index)),'已停止生成']:turn.lines
    const entry={...turn,lines,view:stopped?undefined:turn.view,org:stopped?undefined:turn.org,info:{...turn.info!,ended:Date.now(),interrupted:stopped}}
    save(old=>appendTurn(old,entry,false))
    if(turn.org)display(old=>old.preparing===turn.org?{scope,org:stopped?old.org:turn.org}:old)
    if(turn.view)display(old=>old.pending===turn.view?{complete:stopped?old.complete:turn.view}:old)
    stream('')
    run(undefined)
  }
  useLayoutEffect(()=>{
    if(!pending)return
    const {turn,index}=pending
    if(reading||turn.org){
      if(!open){finish(pending,true);return}
      return playDemo(turn.lines.join('\n'),1650,stream,()=>finish(pending))
    }
    const timer=window.setTimeout(()=>{
      if(index+1>=turn.lines.length)finish(pending)
      else run({turn,index:index+1})
    },index===0?430:270)
    return ()=>window.clearTimeout(timer)
  },[pending,open,!!reading])
  useEffect(()=>{
    if(open&&follow.current&&log.current)log.current.scrollTop=log.current.scrollHeight
  },[turns,pending,open,partial])
  const choices=person?p.sections.map(s=>s.title+'怎么样？'):p.peers?['哪些组织有编制空缺？','梯队需要怎么调整？','优先在哪做专业评定？','持续高负荷集中在哪？',...(p.refData?['工时饱和度在集团排名如何？']:[]),'重点工作进展如何？']:[
    ...(p.insights&&deriveStructure(p.insights)?.scenario?['不增编，如何补强中级力量？']:[]),
    '哪些岗位还没有人员？','哪些岗位缺编或超编？','人员配置有哪些问题？','哪些岗位负荷集中？','重点工作进展如何？',
    ...(p.sections[1].tables.some(t=>t.title==='年度规划')?['2027 年岗位规划有什么变化？']:[]),
    ...(p.insights?.team.staffing?['各职级比例如何？','管理岗比例和副职配置如何？','在册和实际在岗各多少人？']:[]),
    '年龄梯队有什么特点？',
  ]
  const prompts=topics.length?[
    ...(prior?[prior.table?adviceQuestion:evidenceQuestion]:[]),
    ...topics.filter(q=>q.key!==prior?.key).map(q=>q.question)
  ]:choices
  const transcript=pending?[...turns,{...pending.turn,lines:partial?partial.split('\n'):pending.turn.lines.slice(0,pending.index)}]:turns
  if(!open)return null
  return <aside className="hr-rail ai-panel ix-chat pf-chat" ref={panel} aria-label="画像对话"
    onKeyDown={e=>{if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();if(pending)finish(pending,true);else close()}}}>
    <div className="ai-panel-header">
      <div className="ai-panel-title"><img src={brand} width={23} alt=""/>智询</div>
      <div className="ai-panel-header-actions">
        <button className="ai-header-btn" type="button" aria-label="新建对话" disabled={!!pending}
          onClick={()=>{save([]);edit('');display({});follow.current=true;focus()}}><I k="newChat"/></button>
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
          {transcript.map(({question,lines,info,view,org},i)=>{
            const live=!!pending&&i===turns.length
            return <Fragment key={info?.id}>
            <PortraitTurn info={info} question={question} lines={lines} running={live} historical={i<transcript.length-1}>
              <div className="hw-chat past-turn"><p>{question}</p><b><img src={brand} width={20} alt=""/>智询</b>
                {lines.map((line,index)=><p key={index}>{line}</p>)}
              </div>
            </PortraitTurn>
            {(view||org)&&!pending&&<button type="button" className="ep-replay" onClick={()=>{
              display(org?{org,scope}:{complete:view})
              if(panel.current&&getComputedStyle(panel.current).position==='absolute')close()
            }}>查看本轮画布<I k="right" s={14}/></button>}
            </Fragment>
          })}
          {pending?.index===0&&!partial&&<Loading inline/>}
          {!pending&&<ChatQuestions turn={turns.at(-1)?.info?.id}>
            {reading?<Recommendations ask={ask} previous={previous}/>:<div className="hw-suggestions ix-prompts">{prompts.map(q=>
              <button key={q} onClick={()=>ask(q)}>{q}<I k="right" s={14}/></button>)}</div>}
          </ChatQuestions>}
        </div>
      </div></div>
    </PortraitConversation>
  </aside>
}
