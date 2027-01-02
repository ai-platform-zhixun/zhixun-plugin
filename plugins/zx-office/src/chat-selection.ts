export type ChatSelection = {key:string; doc:unknown; from:number; to:number; text:string}

export function chatReplacement(shot:ChatSelection|undefined,doc:unknown,key:unknown,value:unknown){
  if(!shot||shot.key!==key||shot.doc!==doc)throw Error('文档已变化，请重新选择正文。')
  if(typeof value!=='string'||!value.trim()||value.trim()===shot.text||value.length>8000||/[\r\n\0\u2028\u2029]/.test(value.trim()))
    throw Error('请核对改写内容，使用不同的单段正文，最多 8000 个字符。')
  return value.trim()
}
