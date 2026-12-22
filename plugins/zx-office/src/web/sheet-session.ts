import {LocalSheets} from './sheet-materials.ts'

// A module instance lives in one editor iframe. An identifier from another
// editor or a restored message cannot reopen a file on this computer.
export const sheetBrowser=location.protocol==='https:'&&!!document.querySelector('meta[name="zx-parent"]')
const meta=document.querySelector<HTMLMetaElement>('meta[name="zx-sheet-target"]')
const target=meta?decodeURIComponent(meta.content):''
export const sheetFiles=sheetBrowser&&meta?.dataset.assistant==='enabled'?new LocalSheets(target):undefined
if(sheetFiles)window.addEventListener('pagehide',()=>sheetFiles.clear())
export const sheetTypes='.xlsx,.csv,.tsv'

export async function selectForMerge(){
  if(!target)throw Error('请重新打开工作簿。')
  const picker=document.createElement('input')
  picker.type='file'
  picker.multiple=true
  picker.accept=sheetTypes
  const files=await new Promise<File[]>((resolve,reject)=>{
    let timer:number|undefined
    const finish=()=>{
      window.clearTimeout(timer)
      window.removeEventListener('focus',focus)
      resolve(Array.from(picker.files??[]))
    }
    const focus=()=>{timer=window.setTimeout(finish,500)}
    picker.onchange=finish
    picker.oncancel=finish
    window.addEventListener('focus',focus,{once:true})
    try{picker.click()}catch(error){window.removeEventListener('focus',focus);reject(error)}
  })
  if(!files.length)return []
  // A manual import must never become an assistant attachment.
  const session=new LocalSheets(target)
  try{
    const cards=await session.add(files)
    if(cards.length!==files.length)throw Error('存在内容相同的附件，请去除重复文件后重试。')
    return session.open(cards.map(card=>card.path))
  }finally{session.clear()}
}
