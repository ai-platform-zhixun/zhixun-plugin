import type {Kind} from './home'

export type OfficeReply={kind:Kind;text:string}

/** Only compose the task. A user action in the target editor starts generation. */
export function replyCommand(kind:Kind,text:string,blankPath?:string){
  if(typeof text!=='string'||!text.trim()||text.includes('\0'))throw Error('请输入有效的正文。')
  if(kind==='docs'){
    if(text.length>100000)throw Error('请将正文缩短至十万字以内。')
    return {op:'draft',data:blankPath?{text,blankPath}:{text}} as const
  }
  if(kind!=='sheets'&&kind!=='slides')throw Error('请选择要转入的编辑器。')
  if(text.length>15000)throw Error('请将选段缩短至一万五千字以内。')
  const task=kind==='slides'?'根据以下资料制作一份演示文稿。':'请将以下资料整理为可核对的表格。'
  return {op:'compose',data:{key:task+'\n'+text}} as const
}
