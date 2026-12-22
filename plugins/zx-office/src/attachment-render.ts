import {createHash} from 'node:crypto'
import {limits} from './word-material-limits.ts'

export type PreviewEngine={
  convert(request:{extension:string;priority:'foreground';source:{key:string;version:string;bytes:number
    read(signal:AbortSignal,max:number):Promise<{bytes:Uint8Array;version:string}>}},signal:AbortSignal):
    Promise<{pdf:Uint8Array;missingFonts:string[]}>
}

// A self-contained upload, never an address. Admission and PDF generation belong to the host's OfficeKit.
export async function renderAttachment(kit:PreviewEngine|undefined,input:{extension:string;content:string},signal:AbortSignal){
  const {extension,content}=input
  if(!kit||typeof extension!=='string'||!/^(docx?|pptx?|xlsx?)$/.test(extension)||typeof content!=='string'||
    !content||content.length>4*Math.ceil(limits.bytes/3)||content.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(content))
    throw Error('当前附件无法预览。')
  const bytes=Buffer.byteLength(content,'base64')
  if(bytes>limits.bytes)throw Error('附件超出预览大小限制。')
  const version=createHash('sha256').update(content).digest('hex')
  const {pdf,missingFonts}=await kit.convert({extension,priority:'foreground',source:{
    key:'zx-office:attachment:'+extension+':'+version,version,bytes,
    async read(signal,max){
      signal.throwIfAborted()
      if(bytes>max)throw Error('附件超出预览大小限制。')
      return {version,bytes:Buffer.from(content,'base64')}
    }
  }},signal)
  return {pdf:Buffer.from(pdf).toString('base64'),missingFonts}
}
