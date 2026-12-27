import {bound,ruleSources,sourceKey} from './field-dictionary'
import { TagAtlas, audience, groupBuckets, otherGroups } from './TagAtlas'
import { useEffect, useRef, useState } from 'react'
import { taxonomy, outputLabel, linked, pinName, configOf, subjects, categoryOf, methods, fields, ruleSummary, tagStatus, initial, type Tag, type Group, type Field,
  type Workspace, type Config, type Version } from './tag-model'
import { Dialog, type Action } from './TagViews'
import type { Edit } from './TagWizard'

const paths = {
  folder: 'M3 6a1 1 0 0 1 1-1h6l2 2h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M3 10h18',
  all: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  inbox: 'M3 13l3-8h12l3 8v6H3z M3 13h6l1 3h4l1-3h6',
  plus:'M5 12h14 M12 5v14', back:'M20 12H4m7-7-7 7 7 7',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',
  refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  move:'M20 11V7h-9L9 5H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h7m2-3h9m-4-4 4 4-4 4',
  more:'M5 12h.1m6.9 0h.1m6.9 0h.1',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 20a8 7 0 0 1 16 0',
  org:'M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4M6 16v-4h12v4',
  prev:'M14 6l-6 6 6 6',next:'M10 6l6 6-6 6',
  sort:'M8 20V4L4 8m12-4v16l4-4', close:'M6 6l12 12M6 18 18 6',
  rule:'M3 7h5m4 0h9M3 17h9m4 0h5M8 5h4v4H8zM12 15h4v4h-4z', number:'M5 7h14M4 16h14M10 3 7 21M17 3l-3 18',
  text:'M5 8V5h14v3M12 5v14m-4 0h8',
  doc:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4',
  nav:'M4 4h16v16H4zM10 4v16',
}
export function Icon({name}:{name:keyof typeof paths}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor"
    fill="none" strokeWidth={name==='more'?3:1.7} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}

const all='all'
type Popup = {type:'add'} | {type:'rename'; group:Group} | {type:'move'; rows:Tag[]}
type Props = {workspace:Workspace; edit:(e:Edit)=>void; invoke:Action; busy:boolean; error:string; clear:()=>void}
const pageSizes=[10,20,50]
const sources:Record<Field,string>={
  unit:'mart.org_membership.unit_name',department:'mart.org_membership.dept_name',orgPath:'mart.org_membership.display_path',
  education:'core.education · education_level、degree、finish_on', post:'core.job_version.title',
  tenure:'core.employment.from_on',reviews:'mart.review_history · review_year、grade',
  hours:'core.work_month · hours、workdays',outputs:'core.acceptance · state、occurred_at',
}
function references(c:Config):Field[]{
  if(c.kind==='field')return [c.option as Field]
  if(c.kind==='ratio')return ['hours']
  if(c.kind==='education'||c.kind==='reviews')return [c.kind]
  return c.fields
}
function GroupDialog({dialog,workspace,invoke,error,busy,clear,cancel,done}:
  Pick<Props,'workspace'|'invoke'|'error'|'busy'|'clear'> & {dialog:Popup;cancel:()=>void;done:(group:string)=>void}) {
  const original=dialog.type==='rename'?dialog.group:undefined
  const [name,setName]=useState(original?.name||'')
  const [dest,setDest]=useState(dialog.type==='move'?dialog.rows[0].group:'')
  const [removing,remove]=useState(false)
  const count=original?workspace.tags.filter(t=>t.group===original.id).length:0
  const moving=dialog.type==='move'
  const title=moving?'移动到分组':removing?'删除空分组':original?'管理分组':'新建分组'
  const disabled=busy || (moving?dialog.rows.every(t=>t.group===dest):!removing&&(!name.trim()||name.trim()===original?.name))
  async function submit(){
    if(disabled)return
    const result=moving?await invoke('move',{group:dest,items:dialog.rows.map(t=>[t.id,t.stamp])}):
      original?await invoke(removing?'groupRemove':'groupRename',{
        id:original.id,previous:original.name,...(removing?{}:{name:name.trim()})
      }):await invoke('groupAdd',{name:name.trim()})
    if(result) done(removing?all:result.groupId)
  }
  return <Dialog title={title} close={cancel}>
    <form className="lib-dialog" onSubmit={e=>{e.preventDefault();void submit()}}>
      {moving?<><p>{dialog.rows.length===1?configOf(dialog.rows[0]).name:'已选择 '+dialog.rows.length+' 个标签'}</p>
        <label>目标分组<select autoFocus value={dest} onChange={e=>{clear();setDest(e.target.value)}}>
          {workspace.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
          <option value="">未分组</option>
        </select></label></>:removing?<p>确认删除空分组“{original?.name}”？</p>:
        <label>分组名称<input autoFocus value={name} maxLength={24} onChange={e=>{clear();setName(e.target.value)}}/></label>}
      {error&&<div className="tg-error" role="alert">{error}</div>}
      <div className="lib-buttons">
        {original&&!removing&&(count?<span>含 {count} 个标签</span>:<button type="button" className="danger"
          onClick={()=>{clear();remove(true)}}>删除空分组</button>)}
        <button type="button" className="tg-secondary" onClick={cancel}>取消</button>
        <button type="submit" className="tg-primary" disabled={disabled}>
          {moving?'确认移动':removing?'确认删除':original?'保存名称':'创建分组'}</button>
      </div>
    </form>
  </Dialog>
}

function Inspector({bindings,tags,row,group,close,edit,copy,move,invoke,busy,error,history}:
  Pick<Props,'invoke'|'busy'|'error'> & {bindings:Workspace['bindings'];tags:Tag[];row:Tag;group:string;close:()=>void;edit:()=>void;copy:(c:Config)=>void;move:()=>void;history:boolean}) {
  const variants:Version[]=[...(row.draft?[{config:row.draft,version:row.version+1,scope:''}]:[]),
    ...(row.live?[{config:row.live,version:row.version,scope:row.scope}]:[]),...row.history.slice().reverse()]
  const [v,pick]=useState(history&&row.live?row.version:variants[0].version)
  const current=variants.find(item=>item.version===v)!
  const c=current.config
  const semantics=c.kind==='ai'?bound(c,bindings):ruleSources(c,bindings)
  const draft=v>row.version
  const referencedBy=tags.flatMap(t=>[t.live,t.draft].flatMap((item,i)=>
    item&&linked(item).refs.some(([key,ver])=>key===row.id&&ver===v)
      ?[item.name+' v'+(t.version+i)+(i?' · 草稿':t.enabled?'':' · 已停用')]:[]))
  const panel=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    panel.current?.focus({preventScroll:true})
  },[])
  return <div role="region" aria-label="标签详情" className="lib-pane" ref={panel} tabIndex={-1}>
    <div className="lib-pane-head"><span>标签详情</span><button aria-label="收起详情" onClick={close}><Icon name="close"/></button></div>
    <div className="lib-inspector">
      <div className="lib-caption"><h3>{c.name}</h3><select aria-label="查看版本" value={v} onChange={e=>pick(Number(e.target.value))}>
        {variants.map(item=><option key={item.version} value={item.version}>v{item.version} · {item.version>row.version?'草稿':item.version===row.version?tagStatus(row):'历史版本'}</option>)}
      </select></div>
      <dl>{[['标签分组',group],['适用对象',subjects[c.subject]],['标签类型',categoryOf(c)],['输出形式',outputLabel(c)],['生成方式',methods[c.kind]],
        ['业务口径',c.description||'未填写'],['规则内容',ruleSummary(c,tags,bindings)||'未填写'],
        ['运行范围',draft?'发布时指定':current.scope||'全部范围'],['标签更新',row.updated]].map(([k,x])=>
        <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>
      {linked(c).refs.length>0&&<><h3>引用标签</h3>{linked(c).refs.map(pin=><p key={pin[0]}>{pinName(pin,tags)}</p>)}</>}
      {referencedBy.length>0&&<><h3>被引用 · {referencedBy.length}</h3>{referencedBy.map(name=><p key={name}>{name}</p>)}</>}
      {(references(c).length>0||semantics.length>0)&&<><h3>引用字段</h3>
        <dl>{references(c).map(f=><div key={f}><dt>{fields[f]}</dt><dd>{sources[f]}</dd></div>)}
          {semantics.map((b,i)=><div key={i}>
            <dt>{b?.label??'字段待复核'}</dt>
            <dd>{b?.valid?<>{(c.kind==='ai'||c.kind==='source')&&<div>{sourceKey(b)}</div>}{b.note}</>:'请在数据源管理中复核'}</dd>
          </div>)}
        </dl></>}
      {error&&<div role="alert" className="tg-error">{error}</div>}
      <div className="lib-buttons">
        {row.live&&v===row.version&&<button disabled={busy} className="tg-secondary" onClick={async()=>{
          if(await invoke('toggle',{id:row.id,stamp:row.stamp}))close()
        }}>{row.enabled?'停用':'启用'}</button>}
        <button onClick={move} className="tg-secondary">移动分组</button>
        <button onClick={()=>copy(c)} className="tg-secondary">复制为新标签</button>
        {v===variants[0].version&&<button onClick={edit} className="tg-primary">编辑标签</button>}
      </div>
    </div>
  </div>
}

export function Library({workspace,edit,invoke,busy,error,clear}:Props) {
  const {tags,groups}=workspace
  const [group,choose]=useState(all)
  const [category,classify]=useState('')
  const [hideChart,hide]=useState(true)
  const [viewing,templates]=useState(false)
  const [query,search]=useState('')
  const [scope,subject]=useState('')
  const definitions=tags.filter(t=>configOf(t).kind!=='insight')
  const scoped=definitions.filter(t=>!scope||audience(t)===scope)
  const shown=viewing?tags.filter(t=>configOf(t).kind==='insight'):scoped
  const [mode,method]=useState('')
  const [status,filter]=useState('')
  const [checked,check]=useState<string[]>([])
  const [popup,open]=useState<Popup>()
  const [focus,inspect]=useState<{id:string;history:boolean}>()
  const [groupQuery,findGroup]=useState('')
  const [compact,collapse]=useState(false)
  const [page,setPage]=useState(1)
  const [size,limit]=useState(pageSizes[0])
  const [order,sort]=useState<'recent'|'oldest'|'name'|'default'>('default')
  const scroll=useRef<HTMLDivElement>(null)
  const selectAll=useRef<HTMLInputElement>(null)
  const catalog=[{id:all,name:viewing?'全部模板':'全部标签'},...groups,{id:'',name:'未分组'}]
  const sorted=groupBuckets(scoped,groups)
  const tail=new Set(sorted.slice(4).map(g=>g.id))
  const groupName=(id:string)=>id===otherGroups?'其余分组':catalog.find(g=>g.id===id)?.name||'未分组'
  const counts=new Map<string,number>()
  for(const row of shown)counts.set(row.group,(counts.get(row.group)||0)+1)
  const result=shown.filter(t=>{
    const c=configOf(t)
    return (group===all||group===t.group||(group===otherGroups&&tail.has(t.group)))&&
      (!category||categoryOf(c)===category)&&
      (!status||tagStatus(t)===status)&&(!mode||methods[c.kind]===mode)&&
      [c.name,c.description,t.live?.name,groupName(t.group),categoryOf(c)].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  if(order!=='default')result.sort((a,b)=>order==='name'?configOf(a).name.localeCompare(configOf(b).name,'zh-CN'):
    (order==='recent'?-1:1)*a.updated.localeCompare(b.updated))
  const pages=Math.max(1,Math.ceil(result.length/size))
  const current=Math.min(page,pages)
  const rows=result.slice((current-1)*size,current*size)
  const marked=rows.find(r=>r.id===focus?.id)
  const inspector=marked&&focus?{row:marked,history:focus.history}:undefined
  const selected=rows.filter(row=>checked.includes(row.id))
  const activeGroup=groups.find(g=>g.id===group)
  useEffect(()=>{if(selectAll.current)selectAll.current.indeterminate=selected.length>0&&selected.length<rows.length})
  useEffect(()=>{scroll.current?.scrollTo(0,0)},[query,scope,group,mode,status,order,current,size,category])
  useEffect(()=>{if(group===otherGroups?sorted.length<=5:group!==all&&group&&!groups.some(g=>g.id===group))choose(all)},[group,groups,sorted.length])
  function reset(index=1){inspect(undefined);check([]);setPage(index);clear()}
  function filters(){classify('');search('');filter('');method('');reset()}
  function enter(id:string){choose(id);filters()}
  const axes=[group===all?'*':group,category||'*',scope||'*',status||'*']
  function pickAxis(axis:number,key:string){
    const clear=axes[axis]===key
    templates(false);enter(all)
    if(!clear)[choose,classify,subject,filter][axis](key)
    else if(axis===2)subject('')
  }
  function cancel(){open(undefined);inspect(undefined);clear()}
  function start(row?:Tag,c?:Config) {
    cancel();check([])
    if(!row){
      const config=initial(!category||category==='基础属性'?'source':scope==='org'?'ratio':category==='智能洞察'?'ai':
        category==='计算指标'?'ratio':'education')
      if(scope==='person')config.subject='person'
      if(scope==='org')config.subject='department'
      if(scope==='org'&&category==='特征判定')Object.assign(config,initial('condition'),{subject:'department'})
      templates(false);filters()
      if(group===otherGroups)choose(all)
      edit({config,group:activeGroup?.id||''})
      return
    }
    const config=c?{...c,name:c.name.slice(0,43)+' 副本'}:configOf(row)
    edit({row:c?undefined:row,config,group:row.group})
  }
  function folder(item:Group,icon:'folder'|'all'|'inbox'){
    return <div className="lib-group" key={item.id} data-selected={group===item.id}>
      <button aria-label={item.name} aria-current={group===item.id?'true':undefined} onClick={()=>enter(item.id)}>
        <Icon name={icon}/><span>{item.name}</span><span>{item.id===all?shown.length:counts.get(item.id)||0}</span>
      </button>
      {icon==='folder'&&<button className="lib-more" aria-label={'管理分组 '+item.name} title="管理分组" onClick={()=>open({type:'rename',group:item})}><Icon name="more"/></button>}
    </div>
  }
  const add=<button className="tg-primary" aria-label="新建标签" onClick={()=>start()}><Icon name="plus"/>新建标签</button>
  const sortButton=(kind:'name'|'recent',label:string)=><button className="lib-sort" onClick={()=>{
    sort(order===kind?(kind==='recent'?'oldest':'default'):order==='oldest'&&kind==='recent'?'default':kind);reset()
  }}>{label}{order===kind||(kind==='recent'&&order==='oldest')?<span>{order==='recent'?'↓':'↑'}</span>:<Icon name="sort"/>}</button>
  const byGroup=groups.filter(g=>g.name.toLowerCase().includes(groupQuery.trim().toLowerCase()))
  return <div className="library" data-detail={!!inspector} data-compact={compact}
    onKeyDown={e=>{if(e.key==='Escape'&&inspector&&!popup){
      cancel()
      scroll.current?.querySelector<HTMLButtonElement>('tr[data-current=true] .lib-name')?.focus()
    }}}>
    <TagAtlas tags={scoped} all={definitions} scope={scope}
      switchScope={value=>{subject(value);templates(false);enter(all)}}
      viewing={viewing} templates={tags.length-definitions.length}
      showTemplates={()=>{subject('');templates(!viewing);enter(all)}} groups={groups} sorted={sorted} selected={axes} pick={pickAxis}
      collapsed={hideChart||!!inspector} toggle={()=>{if(inspector)cancel();hide(inspector?false:!hideChart)}}/>
    <aside aria-label="标签分组">
      <div className="lib-heading"><h2>标签分组</h2><button title="新建分组" aria-label="新建分组" onClick={()=>open({type:'add'})}><Icon name="plus"/></button></div>
      <input type="search" className="lib-find" aria-label="搜索分组" placeholder="搜索分组名称" value={groupQuery} onChange={e=>findGroup(e.target.value)}/>
      <div className="lib-tree">
        {folder(catalog[0],'all')}
        {byGroup.map(g=>folder(g,'folder'))}
        {!byGroup.length&&groupQuery&&<p>未找到分组</p>}
        {folder(catalog[catalog.length-1],'inbox')}
      </div>
      <div className="lib-mobile-group"><select value={group} aria-label="选择分组" onChange={e=>enter(e.target.value)}>
        {group===otherGroups&&<option value={otherGroups}>其余分组</option>}
        {catalog.map(g=><option value={g.id} key={g.id}>{g.name}（{g.id===all?shown.length:counts.get(g.id)||0}）</option>)}
      </select>
      {activeGroup&&<button aria-label="管理当前分组" onClick={()=>open({type:'rename',group:activeGroup})}><Icon name="more"/></button>}</div>
    </aside>

      <div className="lib-filters">
        {viewing&&<button onClick={()=>{templates(false);enter(all)}}>返回标签</button>}
        <label className="lib-search"><Icon name="search"/><input type="search" aria-label="搜索标签" placeholder="搜索名称、分组或业务口径"
          value={query} onChange={e=>{search(e.target.value);reset()}}/></label>
        {!viewing&&<select aria-label="筛选标签类型" value={category} onChange={e=>{classify(e.target.value);reset()}}>
          <option value="">标签类型</option>{taxonomy.map(({title})=><option key={title}>{title}</option>)}
        </select>}
        <select aria-label="生成方式" value={mode} onChange={e=>{method(e.target.value);reset()}}>
          <option value="">生成方式</option>{Array.from(new Set(Object.values(methods))).filter(m=>(m===methods.insight)===viewing).map(m=><option key={m}>{m}</option>)}
        </select>
        <button className="lib-reset" onClick={filters}>重置</button>
        <button className="lib-refresh" title="刷新列表" aria-label="刷新列表" disabled={busy}
          onClick={()=>{check([]);void invoke('list')}}><Icon name="refresh"/></button>
        {add}
      </div>
    <div className="lib-list">
      <div className="lib-title">
        <button className="lib-collapse" aria-label={compact?'展开分组':'折叠分组'} onClick={()=>collapse(!compact)}><Icon name={compact?'next':'prev'}/></button>
        <h2>{groupName(group)}</h2><span>{result.length}</span>
        <div className="lib-status" aria-label="发布状态">
          {['','已发布','草稿','已停用'].map(s=><button key={s} aria-pressed={s===status}
            onClick={()=>{filter(s);reset()}}>{s||'全部'}</button>)}
        </div>
      </div>
      {selected.length>0&&<div className="lib-bulk"><span>已选 {selected.length} 项</span>
        <button onClick={()=>open({type:'move',rows:selected})}><Icon name="move"/>移动分组</button>
        <button onClick={()=>check([])}>取消选择</button></div>}
      <div className="lib-scroll" ref={scroll}>
        <table aria-label="标签清单">
          <thead><tr>
            <th className="lib-select"><input type="checkbox" aria-label="全选本页" ref={selectAll} disabled={!rows.length}
              checked={!!rows.length&&selected.length===rows.length} onChange={e=>check(e.target.checked?rows.map(r=>r.id):[])}/></th>
            <th>{sortButton('name','标签名称')}</th>
            <th>所属分组</th><th>对象</th><th>输出形式</th><th>状态</th><th>版本</th>
            <th>{sortButton('recent','更新时间')}</th><th>操作</th>
          </tr></thead>
          <tbody>{rows.map(t=>{
            const c=configOf(t)
            const state=tagStatus(t)
            return <tr key={t.id} data-current={t===marked} aria-selected={checked.includes(t.id)}>
              <td className="lib-select"><input type="checkbox" aria-label={'选择 '+c.name} checked={checked.includes(t.id)}
                onChange={e=>check(e.target.checked?[...checked,t.id]:checked.filter(id=>id!==t.id))}/></td>
              <td><button className="lib-name" title={c.name} onClick={()=>inspect({id:t.id,history:false})}>
                <span>{c.name}</span></button>
                {t.live&&t.live.name!==c.name&&<div className="lib-live">生效中 · {t.live.name}</div>}</td>
              <td data-field="分组">{groupName(t.group)}</td><td data-field="对象">{subjects[c.subject]}</td>
              <td data-field="输出" title={methods[c.kind]}>{outputLabel(c)}</td>
              <td data-field="状态"><span className={'lib-state '+(t.enabled?'enabled':t.live?'stopped':'draft')}>{state}</span>
                {t.live&&t.draft&&<div>v{t.version+1} 草稿</div>}</td>
              <td data-field="版本"><button className="lib-version" aria-label={'查看版本 '+c.name} onClick={()=>inspect({id:t.id,history:true})}>v{t.version||1}</button></td>
              <td data-field="更新"><time title={t.updated}>{t.updated.slice(0,10)}</time></td>
              <td><div className="lib-ops">
                <button onClick={()=>start(t)}>编辑</button>
                {t.enabled&&<button disabled={busy} onClick={()=>void invoke('run',{id:t.id,stamp:t.stamp})}>运行</button>}
                <button onClick={()=>start(t,c)}>复制</button>
                <button aria-label={'移动 '+c.name} title="移动分组" onClick={()=>open({type:'move',rows:[t]})}>移动</button>
              </div></td>
            </tr>
          })}</tbody>
        </table>
        {!rows.length&&<div className="lib-empty"><Icon name="inbox"/>
          {category&&!query&&!scope&&!status&&!mode?<><p>暂时没有{category}标签</p>
          <button onClick={()=>start()}>创建标签</button></>:query||category||status||mode?<><p>没有符合筛选条件的标签</p><button onClick={filters}>清空筛选</button></>:
          <><p>此分组还没有标签</p><button onClick={()=>start()}>在此分组新建标签</button></>}</div>}
      </div>
      <div className="lib-pages">
        <span>共 {result.length} 条</span>
        <select aria-label="每页条数" value={size} onChange={e=>{limit(Number(e.target.value));reset()}}>
          {pageSizes.map(n=><option key={n} value={n}>{n} 条 / 页</option>)}</select>
        <button aria-label="上一页" disabled={current===1} onClick={()=>reset(current-1)}><Icon name="prev"/></button>
        <span>{current} / {pages}</span>
        <button aria-label="下一页" disabled={current===pages} onClick={()=>reset(current+1)}><Icon name="next"/></button>
      </div>
    </div>
    {popup&&<GroupDialog dialog={popup} workspace={workspace} error={error} clear={clear} busy={busy} invoke={invoke} cancel={cancel}
      done={id=>{findGroup('');if(popup.type==='add'||(popup.type==='rename'&&id===all&&popup.group.id===group))enter(id)
        check([]);open(undefined)}}/>}
    {inspector&&<Inspector bindings={workspace.bindings} tags={tags} key={inspector.row.id+String(inspector.history)+inspector.row.stamp} {...inspector} group={groupName(inspector.row.group)} error={error}
      edit={()=>start(inspector.row)} copy={c=>start(inspector.row,c)} busy={busy} invoke={invoke} close={cancel}
      move={()=>{open({type:'move',rows:[inspector.row]});inspect(undefined)}}/>}
  </div>
}
