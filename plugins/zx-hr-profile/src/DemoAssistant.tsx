import {useState} from 'react'
import {Brand,Mark,MeaningBadge} from './DemoArt'
import {examples,pickSamples,propose} from './demo-assistant'
import {scenario} from './demo-catalog'
import {displayRule,flow,refreshText,signalRule,type Plan} from './demo-rules'

type Props={
  plans:Plan[]
  origin?:Plan
  adopt:(plan:Plan)=>void
  inspect:(plan:Plan)=>void
  close:()=>void
}

export function DemoAssistant({plans,origin,adopt,inspect,close}:Props){
  const sourceRequest=origin?'用「'+flow(origin)[origin.focus].source+'」的字段制作「'+origin.names[origin.focus]+'」相关标签':''
  const [query,write]=useState(sourceRequest)
  const [proposal,set]=useState(()=>origin?propose('',plans,origin):undefined)
  const plan=proposal?.plan
  const stage=plan&&flow(plan)[plan.focus]
  const reference=proposal?.source
  const generate=(value:string)=>{
    write(value)
    set(propose(value,plans,value===sourceRequest?origin:undefined))
  }
  return <>
    <div className="dm-detail da-advisor">
      <div className="da-compose">
        <textarea aria-label="标签需求" maxLength={240} value={query} rows={3}
          placeholder="例如，找出连续三个月日均工时达到 8.5 小时的员工，标红预警"
          onChange={e=>{write(e.target.value);set(undefined)}}
          onKeyDown={e=>{
            if(!e.nativeEvent.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&query.trim())generate(query)
          }}/>
        <div>
          <button className="dm-link" disabled={!query} onClick={()=>{write('');set(undefined)}}>清空</button>
          <button className="tg-primary" disabled={!query.trim()} onClick={()=>generate(query)}><Brand size={20}/>生成方案</button>
        </div>
      </div>
      {proposal?.error&&<div role="alert" className="dm-alert">{proposal.error}</div>}
      {!plan&&<>
        <h4>从一个人力问题开始</h4>
        <div className="da-requests">
          {examples.map(ex=><button key={ex.topic} onClick={()=>generate(ex.text)}>
            <b>{scenario(ex.topic).topic}</b><span>{ex.text}</span><Mark name="right" size={15}/>
          </button>)}
        </div>
      </>}
      {plan&&stage&&reference&&<section className="da-proposal" aria-label="智询方案" aria-live="polite">
        <div className="da-proposal-title"><Brand size={23}/><h3>{stage.name}</h3><MeaningBadge kind={plan.signals[plan.focus].kind}/></div>
        <div className="da-reuse">已有相关标签<button className="dm-link" onClick={()=>inspect(reference)}>{reference.names[reference.focus]}<Mark name="right" size={14}/></button></div>
        <dl>
          <dt>适用对象</dt><dd>{stage.target}　·　{plan.scope}</dd>
          <dt>判断口径</dt><dd>{displayRule(plan,plan.focus)}</dd>
          <dt>标色条件</dt><dd>{signalRule(plan)}</dd>
          <dt>数据来源</dt><dd>{stage.source}</dd>
          <dt>引用字段</dt><dd className="da-fields">{plan.inputs.map(f=><span key={f}>{f}</span>)}</dd>
          {stage.refs.length>0&&<><dt>引用标签</dt><dd>{stage.refs.map(i=>plan.names[i]).join('、')}</dd></>}
          <dt>建议验证</dt><dd>{pickSamples(plan).join('、')}</dd>
          <dt>刷新方式</dt><dd>{refreshText(plan)}</dd>
        </dl>
        <details className="dm-more"><summary><Brand size={19}/>查看智询起草的提示词</summary><p>{plan.prompt}</p></details>
      </section>}
    </div>
    <div className="dm-row"><button className="tg-secondary" onClick={close}>取消</button>
      <button className="tg-primary" disabled={!plan} onClick={()=>plan&&adopt(plan)}>采用并编辑</button>
    </div>
  </>
}
