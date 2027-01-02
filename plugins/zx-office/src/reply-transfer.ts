import type {Kind} from './home'

export type Quote={name:string;text:string}
export type OfficeReply={kind:Kind;text:string;materials?:Quote[]}

function checkedQuotes(input:Quote[]){
  const names=new Set<string>()
  let size=0
  if(!Array.isArray(input)||!input.length||input.length>12)throw Error('请核对引用正文数量。')
  return input.map(item=>{
    const {name,text}=item??{}
    if(typeof name!=='string'||!name.trim()||name.length>180||/[\\/:*?"<>|\x00-\x1f【】]/.test(name)||names.has(name)||
      typeof text!=='string'||!text.trim()||text.includes('\0')||(size+=text.length)>32000)
      throw Error('请核对引用正文和名称。')
    names.add(name)
    return {name,text}
  })
}

/** Only compose the task. A user action in the target editor starts generation. */
export function replyCommand(kind:Kind,text:string,blankPath?:string,materials?:Quote[]){
  if(materials!==undefined&&(kind!=='docs'||!blankPath))throw Error('引用正文仅用于网页版 Word 新稿。')
  if(typeof text!=='string'||!text.trim()||text.includes('\0'))throw Error('请输入有效的正文。')
  if(kind==='docs'){
    if(text.length>100000)throw Error('请将正文缩短至十万字以内。')
    return {op:'draft',data:blankPath?{text,blankPath,...(materials!==undefined?{materials:checkedQuotes(materials)}:{})}:{text}} as const
  }
  if(kind!=='sheets'&&kind!=='slides')throw Error('请选择要转入的编辑器。')
  if(text.length>15000)throw Error('请将选段缩短至一万五千字以内。')
  const task=kind==='slides'?'根据以下资料制作一份演示文稿。':'请将以下资料整理为可核对的表格。'
  return {op:'compose',data:{key:task+'\n'+text}} as const
}
