import {WorkbenchZoom} from './WorkbenchZoom'
import {useEffect,useState} from 'react'
import {I} from './Charts'
import {Button} from './ui'

type Summary={end:number;net:number;cost:number;rate:number;complete:number;eligible:number;hired:number;plan:number;registration:number;required:number;fields:number;positions:number}
type Status={step:number;facts?:Summary;name?:string;error?:string;id?:string;folder?:string;pages?:string[]}
type Info={company:string;period:string;agency:string;pages:string[]}
type Operation=()=>Promise<void>
type Result={facts:Summary;id:string;name:string;folder:string;pages:string[]}
export type CommonTool='人力数据查询'|'生成图表'|'上报文件生成'
type Switch=(next:CommonTool|'')=>void
const title='证券公司人力资源季度报告'
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
function Action({label,icon,run,primary=false,disabled=false}:{label:string;icon?:string;run:()=>void;primary?:boolean;disabled?:boolean}){
 return <Button variant={primary?'default':'outline'} disabled={disabled} onClick={run}>{icon&&<I k={icon} s={18}/>}{label}</Button>
}
async function api<T>(action:string,id?:string):Promise<T>{
 const response=await fetch('api/zx-hr-profile/v1',{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({op:'quarterly',origin:location.origin,action,id}),signal:AbortSignal.timeout(30000)})
 if(!response.ok){
  const data=await response.json().catch(()=>null)
  throw Error(data?.error||'季度报告暂不可用，请检查本机配置。')
 }
 return response.json()
}
// The optional Office listener accepts an opaque ID, never a path or document bytes.
function openWord(id?:string){
 return new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('未收到文档工作台的回应，请稍后再试。')),50000)
  function finish(message?:string){clearTimeout(timer);if(message)reject(Error(message));else resolve()}
  const request=new CustomEvent('zx-office:quarterly',{detail:{id,finish},cancelable:true})
  if(window.dispatchEvent(request))finish('文档工作台未启用。已生成的文件可从本机目录打开。')
 })
}
async function download(id:string){
 const file=await api<{name:string;bytes:string}>('download',id)
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.bytes),c=>c.charCodeAt(0))],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
 try{const a=document.createElement('a');a.href=url;a.download=file.name;a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
let last:Status={step:0}
const subscribers=new Set<(s:Status)=>void>()
function publish(value:Status){last=value;for(const notify of subscribers)notify(value)}
async function openReport(){
 if(!last.id||last.step===4)return
 const copy=last
 publish({...copy,step:4,error:''})
 try{await openWord(copy.id);publish({...copy,step:5,error:''})}
 catch(e){publish({...copy,step:3,error:(e as Error).message})}
}
async function generate(){
 if(last.step!==0)return
 publish({step:1})
 try{
  const {facts}=await api<{facts:Summary}>('query')
  await pause(520)
  publish({step:2,facts})
  const file=await api<Result>('fill')
  await pause(500)
  publish({...file,step:3})
  await pause(460)
  await openReport()
 }catch(e){publish({step:0,error:(e as Error).message})}
}
const captions=['报告正文','人员增减、岗位及结构','登记、招聘及培训','人工成本、跟进及签字']
function Sheet({pages}:{pages:string[]}){
 const [page,change]=useState(0)
 const [zoom,enlarge]=useState(false)
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(!zoom)return
   if(e.key==='Escape')enlarge(false)
   if(e.key==='ArrowLeft')change(i=>Math.max(0,i-1))
   if(e.key==='ArrowRight')change(i=>Math.min(3,i+1))
  }
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[zoom])
 return <div className={'qr-mat'+(zoom?' qr-zoom':'')} onClick={e=>{if(e.target===e.currentTarget)enlarge(false)}}>
  <button className="qr-page" title={zoom?'缩小预览':'放大预览'} aria-label={zoom?'缩小预览':'放大预览'} onClick={()=>enlarge(!zoom)}>
   {pages[page]&&<img src={pages[page]} alt={captions[page]}/>}
  </button>
  <div className="qr-pager">
   <button aria-label="模板上一页" disabled={page===0} onClick={()=>change(page-1)}><I k="right" s={18}/></button>
   <span>{page+1} / 4　{captions[page]}</span>
   <button aria-label="模板下一页" disabled={page===3} onClick={()=>change(page+1)}><I k="right" s={18}/></button>
  </div>
  {zoom&&<button aria-label="关闭预览" className="qr-close" onClick={()=>enlarge(false)}><I k="x" s={20}/></button>}
 </div>
}
function Trace({step,facts:f,name,error}:Status){
 const rows=[
  ['自动问数',f?'已完成 '+f.fields+' 个字段的取数':'查询人员、登记、招聘、培训和成本数据'],
  ['核对数据',step>=3?'人员增减、岗位分布、登记和成本等合计一致':'按公司口径核对人员增减、分类合计与成本环比'],
  ['填入 Word',name&&f?'已填入 '+f.positions+' 处，机构代码和签字留空':'填入报告正文和 8 张附表，机构代码和签字留空'],
  ['打开文档工作台',step===5?'已打开生成稿，修改后按 Ctrl + S 保存':error&&name?'生成稿已保存，可重试打开':'打开可编辑副本，保留原模板']
 ]
 return <ol className="qr-trace">{rows.map(([label,detail],i)=><li key={label} data-stage={step>i+1||name&&i===2?'done':step===i+1&&!error?'working':'next'}>
   <span>{step>i+1||name&&i===2?'✓':i+1}</span><div><b>{label}</b><p>{detail}</p></div>
  </li>)}</ol>
}
function Quarterly({info}:{info:Info}){
 const [selected,select]=useState(!!last.step||!!last.error)
 const [state,set]=useState(last)
 const [details,showDetails]=useState(false)
 const [warning,warn]=useState('')
 const [waiting,wait]=useState(false)
 useEffect(()=>{
  const handle=(s:Status)=>{set(s);if(s.step||s.error)select(true)}
  subscribers.add(handle);handle(last)
  return ()=>{subscribers.delete(handle)}
 },[])
 const pages=info.pages,filled=state.pages??[]
 const {step,facts:f,name}=state
 const busy=waiting||step>0&&step<5&&!state.error
 async function use(operation:Operation){
  if(busy)return
  warn('');wait(true)
  try{await operation()}catch(err){warn(String((err as Error).message).replace(/^.*?Error: /,''))}
  finally{wait(false)}
 }
 const badge=step===5?'已打开生成稿':step>=3?'已生成副本':step>0?'填报中':selected?'已选择':'选择模板'
 const error=warning||state.error
 return <section className="qr-report">
  <div className="qr-canvas">
   <div className="qr-bar"><h2><span className="qr-word">W</span>{title}</h2>
     <button className="direct" disabled={busy} onClick={()=>use(()=>openWord())}>文档模板中心<I k="right" s={17}/></button>
   </div>
   <Sheet pages={name&&filled.length?filled:pages}/>
   {name&&<small className="qr-preview-hint">{filled.length?"预览为生成时的内容，后续修改以 Word 保存稿为准。":"空白模板预览，生成稿请在文档工作台查看。"}</small>}
  </div>
  <div className="qr-info">
   <div className="row"><h2>{badge}</h2></div>
   {!selected?<div className="qr-choice">
    <button className="qr-option" onClick={()=>select(true)} aria-label={'选择'+title}>
     <span className="qr-doc"><I k="report" s={29}/></span>
     <span><b>{title}</b><small>Word 文档　·　4 页　·　8 张附表</small></span>
     <I k="right" s={20}/>
    </button>
    <div className="qr-intro"><h3>本次填报范围</h3>
     <dl><dt>填报单位</dt><dd>{info.company}</dd><dt>统计期间</dt><dd>{info.period}</dd>
     <dt>取数范围</dt><dd>公司本部及境内分支机构</dd><dt>报送对象</dt><dd>{info.agency}</dd></dl>
    </div>
    <p className="qr-note">本次只使用公司季度数据，不带入当前画像和部门月报。</p>
    <div className="qr-bottom"><Action label="选择此模板" icon="report" primary run={()=>select(true)}/></div>
   </div>:<>
    <p className="qr-range">{info.company}　·　{info.period}</p>
    <div aria-live="polite"><Trace {...state}/></div>
    {f&&<div className="qr-figures">
      <div><small>季末在职</small><b>{f.end} 人</b><small>净增 {f.net} 人</small></div>
      <div><small>完成培训</small><b>{f.complete} 人</b><small>应训 {f.eligible} 人</small></div>
      <div><small>人工成本</small><b>{f.cost.toLocaleString('en-US')} 万元</b><small>环比 +{f.rate}%</small></div>
    </div>}
    {f&&<button className="qr-data" onClick={()=>showDetails(true)}>查看问数明细<I k="right" s={16}/></button>}
    {f&&details&&<dialog className="qr-detail" aria-label="自动问数明细" ref={d=>{if(d&&!d.open)d.showModal()}} onClose={()=>showDetails(false)}>
      <header className="row"><h2>自动问数明细</h2><button className="sq" aria-label="关闭问数明细" onClick={()=>showDetails(false)}><I k="x"/></button></header>
      <p>{info.company} · {info.period}</p>
      <dl>{[
        ['季末在职多少人？比上季增减多少？',f.end+' 人，净增 '+f.net+' 人','表一至表三'],
        ['季末应办理从业登记的人员中，有多少人已登记？',f.registration+' / '+f.required+' 人，尚有 '+(f.required-f.registration)+' 人待登记','表四'],
        ['招聘计划完成了多少？',f.hired+' / '+f.plan+' 人到岗，到岗率 '+(f.hired*100/f.plan).toFixed(1)+'%','表五'],
        ['按去重人数计算，多少员工完成培训？',f.complete+' / '+f.eligible+' 人，完成率 '+(f.complete*100/f.eligible).toFixed(1)+'%','表六'],
        ['本季度人工成本多少？环比变化多少？',f.cost.toLocaleString('en-US')+' 万元，增长 '+f.rate+'%','表七']
      ].map(([q,a,source])=><div key={source}><dt>{q}<small>{source}</small></dt><dd>{a}</dd></div>)}</dl>
      <p>请复核跟进事项，并补充机构代码和签字。</p>
    </dialog>}
    {name?<button title="另存一份 Word" disabled={waiting} className="qr-output" onClick={()=>use(()=>download(state.id!))}><I k="report" s={19}/><span>{name}　另存副本</span></button>:<p className="qr-note">生成后请复核跟进事项，并补充机构代码和签字。文件不会自动发送。</p>}
    <div className="qr-bottom">
     {!busy&&<button className="direct" onClick={()=>{warn('');publish({step:0});showDetails(false);select(false)}}>{name?'另建一份':'返回选模板'}</button>}
     <Action primary disabled={busy} label={busy?['准备中','正在问数','正在核对','正在填报','正在打开 Word','已打开'][step]:name?(error?'重试打开':'打开生成稿'):'自动问数并生成'} icon={busy?undefined:name?'report':'sparkle'} run={()=>use(name?openReport:generate)}/>
    </div>
   </>}
   {error&&<p className="qr-error" role="alert">{error} {state.folder&&<span>文件已保存至 {state.folder}</span>}</p>}
  </div>
 </section>
}

function indicators(f:Summary){
 return [
  ['季末在职人数',f.end+' 人','净增 '+f.net+' 人','人员增减'],
  ['从业登记',f.registration+' / '+f.required+' 人','待登记 '+(f.required-f.registration)+' 人','从业登记'],
  ['招聘到岗',f.hired+' / '+f.plan+' 人','到岗率 '+(100*f.hired/f.plan).toFixed(1)+'%','招聘到岗'],
  ['完成培训',f.complete+' / '+f.eligible+' 人','完成率 '+(100*f.complete/f.eligible).toFixed(1)+'%','员工培训'],
  ['人工成本',f.cost.toLocaleString('en-US')+' 万元','环比 +'+f.rate+'%','人工成本']
 ]
}
function DataView({tool,change}:{tool:CommonTool;change:Switch}){
 const [facts,update]=useState<Summary>()
 const [error,warn]=useState('')
 const [q,ask]=useState('')
 useEffect(()=>{let active=true;void api<{facts:Summary}>('query').then(result=>{if(active)update(result.facts)},e=>{if(active)warn(e.message)});return ()=>{active=false}},[])
 if(error)return <p role="alert">{error}</p>
 if(!facts)return <p role="status">正在查询季度数据</p>
 const f=facts
 const rows=indicators(f)
 const terms=[/在职|人数|变化|净增|在岗|员工总|人员/,/登记|从业/,/招聘|到岗/,/培训|应训|完成|参训/,/费用|成本/]
 const filtered=rows.filter((r,i)=>!q.trim()||terms[i].test(q)||r[0].includes(q.trim()))
 const chart=tool==='生成图表'
 return <div className="qr-data-panel">
  <div className="row"><h2>{chart?'人员事项完成率':'季度指标'}</h2>
   <div className="qr-links"><Action label={chart?'人力数据查询':'生成图表'} icon={chart?'search':'chart'} run={()=>change(chart?'人力数据查询':'生成图表')}/>
   <Action label="上报文件生成" icon="report" primary run={()=>change('上报文件生成')}/></div>
  </div>
  {chart?<div className="qr-bars">{[[f.registration,f.required],[f.hired,f.plan],[f.complete,f.eligible]].map(([n,d],i)=>
    <div key={i}><span>{rows[i+1][0]}</span><div><i style={{width:100*n/d+'%'}}/></div><b>{(n/d*100).toFixed(1)}%</b><span>{n} / {d} 人</span></div>)}
    <p className="qr-note">登记按季末应登记人数统计，招聘按计划人数统计，培训按去重应训人数统计。</p>
  </div>:<>
   <input aria-label="查询季度指标" value={q} onChange={e=>ask(e.target.value)} placeholder="输入关键词，如在职人数、登记、招聘、培训、人工成本"/>
   <div className="qr-links">{['全部','在职人数','登记','招聘','培训','人工成本'].map((x,i)=><Button key={x} variant="ghost" aria-pressed={q===(i?x:'')} onClick={()=>ask(i?x:'')}>{x}</Button>)}</div>
   {filtered.length?<table><thead><tr><th>指标</th><th>本季度</th><th>核对结果</th><th>来源附表</th></tr></thead><tbody>{filtered.map(r=><tr key={r[0]}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>:<p role="status">当前季度没有匹配的指标，请选择上方关键词。</p>}
  </>}
 </div>
}

export function QuarterlyTools({tool,change,home}:{tool:CommonTool;change:Switch;home?:boolean}){
 const [info,update]=useState<Info>()
 const [error,warn]=useState('')
 const [attempt,retry]=useState(0)
 useEffect(()=>{let active=true;warn('');void api<Info>('template').then(value=>{if(active)update(value)},e=>{if(active)warn(e.message)});return ()=>{active=false}},[attempt])
 return <main className="qr-work">
  {home&&<nav className="qr-direct-tools" aria-label="通用工具">{(['人力数据查询','生成图表','上报文件生成'] as const).map((name,i)=><button key={name} onClick={()=>change(name)} aria-pressed={tool===name}><I k={['search','chart','report'][i]} s={26}/>{name}</button>)}</nav>}
  <header className="qr-task"><button className="direct" onClick={()=>change('')}><I k="back" s={18}/>{home?'工作台首页':'返回画像'}</button><h1>{tool}</h1>
   {info&&<><span><I k="org" s={17}/>{info.company}</span><span><I k="calendar" s={17}/>{info.period}</span></>}
   {home&&<WorkbenchZoom/>}
  </header>
  {error?<div className="qr-data-panel" role="alert">{error}<Button onClick={()=>retry(n=>n+1)}>重新读取</Button></div>:!info?<p role="status">正在读取季度报告</p>:tool==='上报文件生成'?<Quarterly info={info}/>:<DataView tool={tool} change={change}/>}
 </main>
}
