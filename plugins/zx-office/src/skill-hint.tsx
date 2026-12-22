import React,{useEffect,useState} from 'react'
import {askOffice,type Catalog} from './skill-request.ts'
import {guides} from './skill-suggestions.ts'

export function SkillHint({kind,selected}:{
  kind:'docs'|'slides'|'sheets';selected:readonly string[]
}){
  const [catalog,setCatalog]=useState<Catalog>()
  const [revision,refresh]=useState(0)
  useEffect(()=>{
    const changed=()=>{setCatalog(undefined);refresh(n=>n+1)}
    window.addEventListener('zx-office-skills-changed',changed)
    return ()=>window.removeEventListener('zx-office-skills-changed',changed)
  },[])
  const ready=selected.length>0
  useEffect(()=>{
    if(!ready){setCatalog(undefined);return}
    let active=true
    const id=setTimeout(()=>{void askOffice<Catalog>({}).then(c=>{if(active)setCatalog(c)}).catch(()=>{})},260)
    return ()=>{active=false;clearTimeout(id)}
  },[ready,revision])
  if(!catalog||!ready)return null
  const purpose=(name:string)=>guides.find(g=>g.name===name&&g.editor===kind)?.reason??
    catalog.entries.find(e=>e.name===name)?.description.replace(/^技能库 · /,'')??'该技能已不可用，请重新选择'
  return <div className="zx-skill-hint" style={{padding:'6px 9px',marginBottom:4,fontSize:12,lineHeight:1.55,color:'var(--text-secondary)',borderLeft:'2px solid var(--accent,currentColor)',overflowWrap:'anywhere'}}>
    <strong style={{color:'var(--text-primary)'}}>本次使用</strong>
    <div style={{maxHeight:'4.7em',overflowY:'auto'}}>
      {selected.map(name=><div key={name}>{name} · {purpose(name)}</div>)}
    </div>
  </div>
}
