import {useState} from 'react'
import {Brand,Mark,Method} from './DemoArt'
import {Dialog} from './TagViews'
import {Editor} from './McpConfig'
import {displayRule,flow,recipeOf,type Plan} from './demo-rules'
import {type Directory,type ManagedSource} from './tag-mcp'
import {scenarios} from './reading-examples'

const fieldMeanings:Record<string,string>={
  画像对象:'按画像中的组织或员工确定记录归属',原文标签:'保留画像中使用的短语，合并同一口径下的不同取值',洞察依据:'同一对象的维度小结、证据或重点发现，未提及的情况不作判断',
  员工编号:'关联同一员工的履历与在册信息，统计时按人去重',最高学历:'按已毕业的最高学历判断是否符合学历范围',毕业日期:'筛选统计基准日及以前已毕业的记录',
  行政归属:'按在册人员的行政组织分组，兼岗人员只计一次',在册状态:'确定统计基准日的在册范围',
  考核年度:'核对考核年份是否连续、完整',考核等级:'逐年核对是否达到优秀等级',
  牵头人:'关联承担项目牵头责任的员工',首次牵头日期:'判断首次带队发生的时间',项目级别:'筛选纳入统计范围的重点项目',
  项目编号:'关联项目与验收记录',验收状态:'区分已验收与尚未验收的项目',
  月份:'识别连续的完整统计月',实际工时:'计算当月日均工时的分子',有效工作日:'计算日均工时的分母，为零时不计算',
  预计退休日:'判断是否进入未来十二个月的退休窗口',主岗:'定位需交接的主要岗位',
  带教人:'识别经验传授人',学员:'关联参加带教和演练的员工',演练纪要:'查找演练角色与实际操作的原文依据',独立主持记录:'核对是否独立主持过整场恢复',
  关键任务:'确定需要接手的工作',交接要求:'核对接替人应当具备的独立操作记录',
  成果编号:'关联同一成果的登记与使用记录，按成果去重',所属组织:'按牵头单位归集成果',登记日期:'判断成果是否在本期登记',
  使用状态:'区分正式采纳、已使用、试用和待评审',使用单位:'核对成果的实际使用方',
}

export const noteKey=(source:string,field:string)=>source+' / '+field
export const meaningOf=(d:Directory,source:string,field:string)=>d.notes[noteKey(source,field)]??fieldMeanings[field]??field

type Props={
  openCatalog?:()=>void
  plans:Plan[];drafts:Plan[];directory:Directory;update:(d:Directory)=>void
  start:(p:Plan,i:number)=>void;assist:(p:Plan)=>void;create:(s:ManagedSource)=>void
}
export function SourceBrowser({openCatalog,plans,drafts,directory,update,start,assist,create}:Props){
  const {systems}=directory
  const rows=plans.map(plan=>({plan,stage:flow(plan)[plan.focus]}))
  const local=Array.from(new Set(rows.filter(r=>!r.plan.condition).map(r=>r.stage.source)))
  const [selected,pick]=useState(local[0])
  const [rule,choose]=useState(0)
  const [term,search]=useState('')
  const [tab,show]=useState('字段目录')
  const [editing,edit]=useState<ManagedSource|'new'>()
  const [definition,define]=useState<{field:string;text:string}>()
  const [deleting,remove]=useState(false)
  const [notice,tell]=useState('')
  const system=systems.find(s=>s.id===selected)
  const b=system?.bindings[0]
  const refs=rows.filter(r=>system?r.plan.mcp?.some(l=>l.sourceId===selected):r.stage.source===selected)
  const draftCount=drafts.filter(p=>p.mcp?.some(l=>l.sourceId===selected)).length
  const inUse=refs.length+draftCount>0
  const origin=refs[rule]??refs[0]
  const localFields=(source:string)=>[...new Set(rows.filter(r=>r.stage.source===source).flatMap(r=>r.stage.fields))]
  const fields=b?b.fields.map(f=>({name:f.label,key:f.key,unit:f.unit,meaning:f.meaning})):
    localFields(selected).map(name=>({name,key:name,unit:'',meaning:meaningOf(directory,selected,name)}))
  const matches=(parts:(string|undefined)[])=>parts.join(' ').toLowerCase().includes(term.trim().toLowerCase())
  const groups=[
    {name:'MCP 系统',items:systems.map(s=>{
      const a=s.bindings[0]
      return {id:s.id,name:a.name,count:a.fields.length,match:matches([a.name,a.tool,...a.fields.flatMap(f=>[f.key,f.label,f.meaning])])}
    })},
    ...['业务数据','画像资料'].map((name,i)=>({name,items:local.filter(k=>k.includes('画像 · ')===Boolean(i)).map(k=>{
      const names=localFields(k)
      return {id:k,name:k,count:names.length,match:matches([k,...names,...names.map(f=>meaningOf(directory,k,f))])}
    })}))
  ]
  function select(key:string){pick(key);show('字段目录');choose(0);tell('')}
  function saveSource(next:ManagedSource){
    update({...directory,systems:systems.some(v=>v.id===next.id)?systems.map(v=>v.id===next.id?next:v):[...systems,next]})
    edit(undefined);search('');select(next.id);tell('系统已保存，可在标签规则中引用')
  }
  function saveMeaning(){
    if(!definition?.text.trim())return
    const text=definition.text.trim()
    if(system){
      const revision=system.revision+1
      saveSource({...system,revision,bindings:system.bindings.map(link=>({...link,revision,
        fields:link.fields.map(f=>f.key===definition.field?{...f,meaning:text}:f)}))})
    }else update({...directory,notes:{...directory.notes,[noteKey(selected,definition.field)]:text}})
    define(undefined);tell('字段语义已保存')
  }
  return <>
    <div className="dm-head ds-heading"><h2>语料管理</h2>
      <span>{local.length} 个本地来源　·　{systems.length} 个 MCP 系统</span>
      {openCatalog&&<button className="tg-secondary" onClick={openCatalog}>岗位与能力要求</button>}
      <button className="tg-primary" onClick={()=>edit('new')}><Mark name="plus" size={16}/>新增 MCP 系统</button>
    </div>
    <div className="dm-split ds-layout">
      <aside className="dm-card ds-tree">
        <input type="search" placeholder="搜索来源、字段或语义" aria-label="搜索来源、字段或语义" value={term} onChange={e=>search(e.target.value)}/>
        <div>{groups.map(group=>{
          const items=group.items.filter(it=>it.match)
          return items.length>0&&<section key={group.name}><h4>{group.name}<span>{items.length}</span></h4>
          {items.map(it=><button key={it.id} aria-pressed={selected===it.id} onClick={()=>select(it.id)}>
            {group.name==='MCP 系统'?<span className="ds-node">M</span>:<Mark name="source" size={15}/>}
            <b>{it.name}</b><small title="字段数">{it.count}</small>
          </button>)}</section>
        })}
        {!groups.some(g=>g.items.some(x=>x.match))&&<p>没有匹配的来源</p>}</div>
      </aside>
      <section className="dm-card ds-panel" key={selected}>
        <div className="dm-head ds-title">
          <h3>{b?.name??selected}</h3>
          {b?<><span className="ds-ok">本地校验通过</span><span>v{system?.revision}</span></>:<span>{recipeOf(origin.plan).period}</span>}
          <div className="da-creation">{system?
            <><button className="dm-link" onClick={()=>remove(true)}>删除</button>
            <button className="tg-secondary" onClick={()=>edit(system)}>编辑配置</button>
            <button className="tg-primary" onClick={()=>create(system)}>新建标签</button></>:
            <><button className="tg-secondary da-ai" onClick={()=>assist(origin.plan)}><Brand size={20}/>智询推荐标签</button>
            <button className="tg-primary" onClick={()=>start(origin.plan,origin.plan.focus)}><Mark name="plus"/>用这些字段新建标签</button></>}
          </div>
        </div>
        {notice&&<div className="ds-ok" role="status">{notice}</div>}
        {b&&system&&<div className="ds-meta">
          <div><span>只读工具</span>{b.tool}</div><div><span>适用对象</span>{system.bindings.map(v=>v.key==='org_code'?'组织':'员工').join(' / ')}</div>
          <div><span>统计月份</span>{b.month}</div>
          <div><span>MCP 服务地址</span>{b.endpoint}</div>
        </div>}
        <div className="ds-tabs">{(b?['字段目录','数据预览','引用标签']:['字段目录']).map(t=>
          <button key={t} aria-pressed={tab===t} onClick={()=>show(t)}>{t}{t==='字段目录'?' '+fields.length:t==='引用标签'?' '+refs.length:''}</button>)}</div>
        {tab==='字段目录'&&<div className="dm-table"><table aria-label="字段用途"><thead>
          <tr><th>字段名称</th>{b&&<th>单位</th>}<th>业务语义</th><th>引用标签</th><th>操作</th></tr></thead>
          <tbody>{fields.map(f=>{
            const uses=refs.filter(r=>b?r.plan.mcp?.some(v=>v.sourceId===selected&&v.fields.some(c=>c.key===f.key)):r.stage.fields.includes(f.key))
            return <tr key={f.key}><td><b>{f.name}</b>{b&&<code>{f.key}</code>}</td>{b&&<td>{f.unit||'—'}</td>}
            <td>{f.meaning}</td><td>{uses.length}</td>
            <td><button className="dm-link" aria-label={'编辑语义 · '+f.name} onClick={()=>define({field:f.key,text:f.meaning??''})}>编辑语义</button></td></tr>
          })}</tbody></table></div>}
        {system&&tab==='数据预览'&&system.bindings.map(link=><div className="dm-table" key={link.key}>
          <table><thead><tr><th>{link.key==='org_code'?'组织':'员工'}</th><th>{link.key}</th>{link.fields.map(f=><th key={f.key}>{f.label}</th>)}</tr></thead>
          <tbody>{link.rows.map(r=><tr key={r.code}><td>{scenarios.find(v=>v.id===r.code)?.name}</td><td>{r.code}</td>
            {link.fields.map((f,i)=><td key={f.key}>{r.values[i]===null?'未提供':r.values[i]+f.unit}</td>)}</tr>)}</tbody></table>
        </div>)}
        {system&&tab==='引用标签'&&<>
          {refs.map(r=>{const link=r.plan.mcp!.find(l=>l.sourceId===selected)!
            return <div className="ds-ref" key={r.plan.id+'-'+r.plan.focus}><b>{r.stage.name} · v{r.plan.version}</b>
              <span>系统 v{link.revision}　{link.fields.map(f=>f.label).join('、')}</span></div>})}
          {!refs.length&&<p>尚无已发布标签引用此系统。</p>}
          {!!draftCount&&<p>另有 {draftCount} 个草稿引用此系统。</p>}
        </>}
        {!system&&<><h4>关联标签 · {refs.length}</h4>
          <div className="da-fields">{refs.map((r,i)=><button key={r.plan.id+'-'+r.plan.focus} aria-pressed={r===origin}
            onClick={()=>choose(i)}><Mark name="tag" size={15}/>{r.stage.name}</button>)}</div>
          <div className="dm-head"><h4>生成规则</h4><span>{origin.stage.target}标签</span><Method kind={origin.stage.method}/></div>
          <div className="dm-note">{displayRule(origin.plan,origin.plan.focus)}</div>
          <p>引用字段　{origin.stage.fields.join('、')}</p></>}
      </section>
    </div>
    {editing&&<Editor existing={editing==='new'?undefined:editing} sources={systems} newId={'system-'+Date.now()} saveSource={saveSource} close={()=>edit(undefined)}/>}
    {definition&&<Dialog title="编辑字段语义" close={()=>define(undefined)}>
      <label className="ds-meaning">{fields.find(f=>f.key===definition.field)?.name}
      <textarea aria-label="业务语义" rows={3} maxLength={100} value={definition.text} onChange={e=>define({...definition,text:e.target.value})}/></label>
      <div className="dm-head"><button className="tg-secondary" onClick={()=>define(undefined)}>取消</button>
        <button className="tg-primary" disabled={!definition.text.trim()} onClick={saveMeaning}>保存语义</button></div>
    </Dialog>}
    {deleting&&system&&<Dialog title="删除系统" close={()=>remove(false)}>
      <p>{inUse?'已有标签或草稿引用此系统，请先移除引用。':'确认删除「'+b?.name+'」的系统配置和字段？'}</p>
      <div className="dm-head"><button className="tg-secondary" onClick={()=>remove(false)}>取消</button>
        <button className="tg-primary" disabled={inUse} onClick={()=>{
          update({...directory,systems:systems.filter(v=>v.id!==selected)});remove(false);search('');select(local[0])
        }}>确认删除</button></div>
    </Dialog>}
  </>
}
