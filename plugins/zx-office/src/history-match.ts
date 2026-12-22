import {createReadStream} from 'node:fs'
import {lstat} from 'node:fs/promises'
import {basename} from 'node:path'
import {createInterface} from 'node:readline'

/** Only visible message text participates. Ignore tool payloads, selection metadata and attachment paths. */
export async function match(file:{kind:"sheets"|"slides";path:string;key:string;log:string},query:string,signal:AbortSignal):Promise<{title:string;context:string;key:string;updated:number}|undefined>{
  const label=file.kind==='sheets'?'Excel':'PPT'
  const context=label+' · '+(file.path?basename(file.path):'未保存')
  let title='',found=context.toLowerCase().includes(query)
  const input=createReadStream(file.log,{encoding:'utf8',signal})
  const lines=createInterface({input,crlfDelay:Infinity})
  try{
    for await(const line of lines){
      let item
      try{item=JSON.parse(line)}catch{continue}
      if(!['user','assistant'].includes(item?.role)||typeof item.text!=='string')continue
      if(!title&&item.role==='user')title=item.text.trim().replace(/\s+/g,' ').slice(0,80)
      if(!found&&item.text.toLowerCase().includes(query))found=true
      if(found&&title)return {title,context,key:file.key,updated:(await lstat(file.log)).mtimeMs}
    }
  }catch(error){
    if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error
  }finally{lines.close();input.destroy()}
}
