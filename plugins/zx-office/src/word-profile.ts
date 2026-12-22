import {prefix} from './skills/committee-minutes/scripts/check.ts'

type Paragraph={attrs:{styleId?:unknown};textContent:string}
type Document={forEach:(visit:(node:Paragraph)=>void)=>void}

// Recognise the ordered, versioned native styles after reopening. Paragraph
// positions and field contents can change during manual drafting.
export function isMinutes(doc:Document){
  const required=['Board','Title','Brief','Resolution','Chair','Attendees']
  let index=0
  doc.forEach(node=>{
    if(index===required.length||node.attrs.styleId!==prefix+required[index])return
    const text=node.textContent.replace(/\s/g,'')
    if(index===0&&text!=='技术架构委员会'||index===1&&text!=='会议纪要')return
    index++
  })
  return index===required.length
}

export function wordProfile<T extends Document>(doc:T,review?:(doc:T)=>unknown){
  try{
    const minutes=isMinutes(doc)
    const assessment=!!review?.(doc)
    if(minutes!==assessment)return minutes?'committee-minutes':'open-source-review'
  }catch{
    // A document whose table structure has changed can still be edited by hand.
  }
}
