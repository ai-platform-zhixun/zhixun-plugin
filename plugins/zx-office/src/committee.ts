import React,{useEffect,useState} from 'react'
import type {Editor} from '@tiptap/core'
import {askOffice,type Catalog} from './skill-request.ts'
import {inspect,prefix,sections,skillName,validate,type Line,type Key} from './skills/committee-minutes/scripts/check.ts'
import {currentTemplate} from './skill-request.ts'
import {declined} from './office-policy.ts'
import {isMinutes} from './word-profile.ts'

function readLines(editor:Editor){
  const lines:Line[]=[]
  editor.state.doc.forEach((node,start)=>{
    const style=node.attrs.styleId
    if(typeof style!=='string'||!style.startsWith(prefix))return
    const key=style.slice(prefix.length) as Key
    if(!Object.hasOwn(sections,key))return
    const heading=key==='Board'||key==='Title'
    const body=key==='Brief'||key==='Resolution'
    const size=heading?84:key==='Imprint'?24:32
    let format=''
    node.forEach((run,offset)=>{
      if(!run.isText||!run.text?.trim())return
      const attrs=run.marks.find(mark=>mark.type.name==='docTextStyle')?.attrs
      const label=(key==='Chair'||key==='Attendees')&&offset<node.textContent.indexOf('：')+1
      if(attrs?.sizeHalfPoints!==size)format='请核对字号'
      else if(heading&&String(attrs.color).replace('#','').toUpperCase()!=='DA0000')format='请核对红头颜色'
      else if(attrs.eastAsiaFont!==(heading?'宋体':label?'黑体':'仿宋'))format='请核对字体'
    })
    if(body&&(node.attrs.lineRawTwips!==579||node.attrs.lineRule!=='exact'))format='请核对正文行距'
    if(['Imprint','Print','Record','Copies'].includes(key)&&!node.attrs.borderLines&&!node.attrs.borders)format='请核对分隔线'
    if(key==='Chair'&&!node.attrs.pageBreakBefore)format='请核对名单分页'
    lines.push({key,text:node.textBetween(0,node.content.size,'','\t'),pos:start+1,length:node.content.size,format})
  })
  return lines
}
export function fillMinutes(editor:Editor,slots:ReturnType<typeof inspect>['slots'],values:Iterable<[string,unknown]>){
  const live=inspect(readLines(editor))
  const changes: {from:number;to:number;value:string}[]=[]
  for(const [field,raw] of values){
    const value=String(raw).trim()
    if(!value)continue
    const warning=validate(field,value)
    if(warning)throw Error(field+' · '+warning)
    if(!live.slots[field]||JSON.stringify(live.slots[field])!==JSON.stringify(slots[field]))throw Error('正文已变化，请重新核对')
    for(const {from,to} of live.slots[field]){
      if(editor.state.doc.textBetween(from,to)!=='【'+field+'】')throw Error('填写位置发生变化，请重新定位')
      changes.push({from,to,value})
    }
  }
  if(!changes.length)throw Error('请至少填写一项')
  const tr=editor.state.tr
  for(const {from,to,value} of changes.sort((a,b)=>b.from-a.from)){
    const marks=tr.doc.resolve(from).nodeAfter?.marks
    tr.replaceWith(from,to,editor.schema.text(value,marks))
  }
  editor.view.dispatch(tr)
  if(!editor.state.doc.eq(tr.doc))throw Error('请检查文档保护和修订状态')
  return changes.length
}

export function useCommittee(editor:Editor){
  const [revision,refresh]=useState(0)
  const [enabled,setEnabled]=useState<boolean>()
  const active=React.useMemo(()=>isMinutes(editor.state.doc),[editor,revision])
  useEffect(()=>{
    const update=()=>refresh(n=>n+1)
    editor.on('update',update)
    return ()=>{editor.off('update',update)}
  },[editor])
  useEffect(()=>{
    if(!active)return
    let alive=true
    const load=()=>void askOffice<Catalog>({}).then(c=>{
      if(alive)setEnabled(c.entries.some(e=>e.name===skillName)&&!c.hidden.includes(skillName))
    },()=>{if(alive)setEnabled(false)})
    load()
    window.addEventListener('zx-office-skills-changed',load)
    return ()=>{alive=false;window.removeEventListener('zx-office-skills-changed',load)}
  },[editor,active])
  const review=React.useMemo(()=>inspect(active?readLines(editor):[]),[editor,active,revision])
  function skills(instruction:string,manual:string[]){
    const selected=manual.filter(name=>!declined(instruction,name)&&name!==skillName)
    if(!active||currentTemplate()!=='committee-minutes'||!enabled||declined(instruction,skillName))return selected
    return Array.from(new Set([skillName,...selected]))
  }
  return {active,review,skills,enabled}
}
