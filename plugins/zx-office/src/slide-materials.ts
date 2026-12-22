import {addSources,checkFiles,checkText,MaterialError,limits} from './word-material-limits.ts'
import {assertZipInflatesWithinLimits,docxToText,pptxToText} from 'zx:slide-parser'

async function extract(bytes:Uint8Array,ext:string){
  if(ext==='pptx'||ext==='docx'){
    // Apply browser budgets before the engine expands or parses XML.
    await assertZipInflatesWithinLimits(bytes,{maxParts:2000,maxPartBytes:limits.xml,maxTotalBytes:16*1024*1024})
    return ext==='pptx'?pptxToText(bytes):docxToText(bytes,{maxChars:limits.chars+1})
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
}

type Card={path:string;name:string;sizeBytes:number;ext:string}
type Source={card:Card;digest:string;text:string;chars:number}

// Only the card crosses into the editor's chat state. Neither File nor extracted
// text belongs in a restored message or a server-side attachment directory.
export class SlideMaterials {
  private target:string
  constructor(target=''){this.target=target}
  private sources:Source[]=[]
  private version=0
  private pending=false

  clear(){
    this.version++
    this.sources=[]
    this.pending=false
  }

  remove(path:string){
    this.sources=this.sources.filter(source=>source.card.path!==path)
    this.version++
    this.pending=false
  }

  async add(files:File[]):Promise<Card[]>{
    if(this.pending)throw new MaterialError('请等上一批附件读取完成。')
    checkFiles(files.map(file=>({name:file.name,sizeBytes:file.size})),'slides')
    const version=this.version
    this.pending=true
    try{
      const next=await addSources(this.sources,files,async file=>{
        const name=file.name
        if(name.toLowerCase()===this.target.toLowerCase())throw new MaterialError('请勿将当前演示文稿添加为材料。')
        const ext=name.split('.').pop()!.toLowerCase()
        const bytes=new Uint8Array(await file.arrayBuffer())
        const text=await extract(bytes,ext)
        if(!text.trim()||text.includes('\0'))throw new MaterialError('没有可读取的正文，请检查文件。')
        checkText(text.length,0)
        checkText(text.length,text.split(/\r\n?|\n/).length)
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
        const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
        const card={path:'local-slide:'+id,name,sizeBytes:file.size,ext}
        return {card,digest,text,chars:text.length}
      },async item=>item.chars)
      if(this.version!==version)return []
      const added=next.slice(this.sources.length)
      this.sources=next
      return added.map(item=>item.card)
    }catch(error){
      if(this.version!==version)return []
      if(error instanceof MaterialError)throw error
      throw new MaterialError('无法读取正文，请检查文件或另存为 UTF-8 TXT。')
    }finally{
      if(this.version===version)this.pending=false
    }
  }

  read(path:string,offset:number,length:number,sent:readonly string[]){
    const source=this.sources.find(item=>item.card.path===path)
    if(!source||!sent.includes(path)||!Number.isSafeInteger(offset)||offset<0||
        !Number.isSafeInteger(length)||length<1)return {ok:false,error:'请重新添加附件。'}
    const start=Math.min(offset,source.chars)
    return {ok:true,name:source.card.name,totalChars:source.chars,offset:start,
      text:source.text.slice(start,start+Math.min(24000,length))}
  }
}
