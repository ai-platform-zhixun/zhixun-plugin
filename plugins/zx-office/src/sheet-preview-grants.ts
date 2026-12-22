import {randomUUID} from 'node:crypto'
import {readSourceBytes} from './attachment-source.ts'
import {limits} from './word-material-limits.ts'

type Meta={name:string;path:string;sizeBytes:number}
type Link={path:string;identity:string;digest:string}
class SheetPreviewGrants{
  private readonly links=new Map<string,Link>()
  clear(){this.links.clear()}
  release(id:string){this.links.delete(id)}
  // Called only with the result of the native file picker, never renderer-supplied paths.
  async issue<T extends Meta>(items:readonly T[]):Promise<(T&{zxPreviewTicket?:string})[]>{
    const result=[]
    for(const item of items){
      if(item.sizeBytes<=limits.bytes&&!/\.(?:png|jpe?g|webp|gif|xlsm)$/i.test(item.name)){
        try{
          const {identity,digest}=await readSourceBytes(item.path)
          const id=randomUUID()
          this.links.set(id,{path:item.path,identity,digest})
          if(this.links.size>128)this.links.delete(this.links.keys().next().value!)
          result.push({...item,zxPreviewTicket:id})
          continue
        }catch{ /* Failed preview must not prevent the existing attachment workflow. */ }
      }
      result.push(item)
    }
    return result
  }
  async read(id:string){
    const grant=this.links.get(id)
    if(!grant)throw Error('请重新添加附件。')
    const data=await readSourceBytes(grant.path)
    if(this.links.get(id)!==grant||data.identity!==grant.identity||data.digest!==grant.digest)
      throw Error('附件已变化，请重新添加。')
    return data.bytes.toString('base64')
  }
}
const sessions=new WeakMap<object,SheetPreviewGrants>()
export function sheetPreviewGrants(session:object){
  if(!sessions.has(session))sessions.set(session,new SheetPreviewGrants())
  return sessions.get(session)!
}
