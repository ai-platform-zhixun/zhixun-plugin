import {createHash,randomUUID} from 'node:crypto'

type FileRow={name:string;key:string;delivery?:string}
type Store<T>=(name:string,delivery?:string)=>Promise<T>

export function deliveryIndex<T extends FileRow>(list:()=>Promise<T[]>,changed:(row:T,bytes:Buffer)=>Promise<boolean>){
  // Serialize lookup and first publication for the same answer, including
  // retries from another tab. The index itself lives in atomic file metadata.
  const pending=new Map<string,Promise<unknown>>()
  return async(source:string,bytes:Buffer,name:string,version:string,store:Store<T>)=>{
    if(!/^[a-f0-9]{64}$/.test(source)||!['','working','original'].includes(version))throw Error('成果标识无效')
    const match=/^(.+)\.(docx|xlsx|pptx)$/i.exec(name)
    if(!match||name.length>160||/[\\/\x00-\x1f]/.test(name))throw Error('成果文件名无效')
    const delivery=createHash('sha256').update(source).update(JSON.stringify(name)).update(bytes).digest('hex')
    const copy=(label:string)=>match[1].slice(0,160-label.length-match[2].length-3)+'（'+label+'）.'+match[2]
    if(version==='original')return {file:await store(copy('交付版副本 '+randomUUID().slice(0,8)))}
    const task=(pending.get(delivery)??Promise.resolve()).catch(()=>{}).then(async()=>{
      const file=(await list()).find(row=>row.delivery===delivery)
      if(!file)return {file:await store(copy('工作副本'),delivery)}
      return {file,changed:!version&&await changed(file,bytes)}
    })
    pending.set(delivery,task)
    try{return await task}
    finally{if(pending.get(delivery)===task)pending.delete(delivery)}
  }
}
