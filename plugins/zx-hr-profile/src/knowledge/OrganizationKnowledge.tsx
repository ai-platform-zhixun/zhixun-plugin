import {useEffect,useState} from 'react'
import {request} from '../Scope'
import {organizationBranches} from '../directory-tree'
import type {GroupV2} from '../PortraitSession'
import {Standards} from './Standards.jsx'

export type Session = {current?:string; standards:Map<string,unknown>}

export function OrganizationKnowledge({group,session}:{group:GroupV2;session:Session}){
  const unit=organizationBranches(group,'').find(u=>u.label==='飞创公司')
  const departments=unit?.departments??[]
  const [name,select]=useState(session.current??'智能产品部')
  const selected=departments.find(d=>d.label===name)??departments[0]
  const [attempt,retry]=useState(0)
  const [result,update]=useState<{id:string;data?:GroupV2['profile']}>()
  const id=JSON.stringify([unit?.index,selected?.index,group.revision,attempt])
  useEffect(()=>{
    if(!unit||!selected)return
    const abort=new AbortController()
    request({path:[unit.index,selected.index],tags:[]},abort.signal,attempt>0).then(res=>{
      if(abort.signal.aborted)return
      if(res.model!=='2.0'||res.revision!==group.revision||res.profile?.title!==selected.label||
          !res.profile.insights?.team?.staffing?.posts?.length||!res.profile.insights?.facts?.roles?.length)
        throw Error('缺少同版部门汇总')
      update({id,data:res.profile})
    }).catch(()=>{if(!abort.signal.aborted)update({id})})
    return ()=>abort.abort()
  },[id])
  if(!unit||!selected)return <p role="status">当前名册没有可配置的飞创公司部门。</p>
  const choose=(name:string)=>{session.current=name;select(name)}
  return <div className="kb-config">
    {result?.id!==id?<p role="status">正在读取{selected.label}的岗位和人员配置…</p>:
      !result.data?<div role="alert">未能读取{selected.label}的岗位数据。
        <button onClick={()=>retry(n=>n+1)}>重新读取</button>
        <select aria-label="切换部门" value={selected.label??''} onChange={e=>choose(e.target.value)}>
          {departments.map(d=><option key={d.index}>{d.label}</option>)}
        </select></div>:
      <Standards key={id} profile={result.data} departments={departments} catalog={group.catalog}
        pick={choose} session={session.standards}/>}
  </div>
}
