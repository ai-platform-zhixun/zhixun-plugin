import { readFile, stat, unlink } from 'node:fs/promises'
import { basename } from 'node:path'

type Question = {kind:'message'; title:'zx-slides-recovery'; message:string; detail:string}
type Answer = {canceled?:boolean; response?:number}

/** A dismissal must never consume a copy. Check both files again after the human decision. */
export async function chooseSlideDraft(path:string, copy:string, original:Uint8Array, newer:boolean,
  ask:(question:Question)=>Promise<Answer>) {
  const snapshot=await stat(copy,{bigint:true})
  const result=await ask({kind:'message',title:'zx-slides-recovery',message:basename(path),detail:newer?'newer':''})
  if(result.canceled || (result.response!==0 && result.response!==1))return null
  const current=await readFile(path)
  if(!current.equals(original))throw Error('原文件已更新，请重新打开并核对恢复副本。')
  const bytes=result.response===0?await readFile(copy):undefined
  const live=await stat(copy,{bigint:true})
  if(live.ino!==snapshot.ino||live.ctimeNs!==snapshot.ctimeNs||live.mtimeNs!==snapshot.mtimeNs||live.size!==snapshot.size)
    throw Error('恢复副本已更新，请重新打开后再选择。')
  if(bytes)return {bytes,recovered:true}
  await unlink(copy)
  return {bytes:original,recovered:false}
}
