// Appended to the pinned Docs main module. Only the editor IPC sees DOCX bytes.
import { safeStorage as zxProtection } from 'electron'
import { stat as zxStat } from 'node:fs/promises'

let zxStore: WordHistory | undefined
function zxHistory() {
  if (!zxStore) {
    zxStore = new WordHistory(userDataPath('zx-versions.sqlite'),historyProtection(zxProtection,zxDesktopManifest))
    app.once('will-quit',()=>{ zxStore?.close(); zxStore = undefined })
  }
  return zxStore
}

const zxDocs=new Map<number,{file:string;id:string;hash:string}>()
async function zxTrackFile(file: string, hash: string,wc:number,saving:boolean) {
  const prior=zxDocs.get(wc)
  zxDocs.delete(wc)
  try {
    const info = await zxStat(file,{bigint:true})
    if (!info.ino || info.nlink !== 1n) return
    const identity = [info.dev,info.ino,info.birthtimeNs].join('-')
    const id=zxHistory().document(identity,hash,saving&&prior?.file===file?prior.id:undefined)
    zxDocs.set(wc,{file,id,hash})
    const old = zxHistory().known(identity)
    let moved: string | undefined
    // Never infer a rename from identical contents alone, e.g. two copies of a template.
    if (old?.hash === hash && typeof old.path === 'string' && old.path !== file) {
      const absent = await zxStat(old.path).then(()=>false,err=>err.code === 'ENOENT')
      if (absent) {
        moved = old.path
        if(process.env.ZX_UNIFIED_WORD==='1')return
        const store = getProjectStore()
        const target = store.resolveChatForFile(file)
        if (!store.loadChat(target.projectId,target.chatId,1).length) projectFileRenamed(moved,file)
      }
    }
    zxHistory().remember(identity,file,hash,moved)
  } catch { /* A failed identity lookup must not change the outcome of the file operation. */ }
}

function zxForkChat(wcId: number, file: unknown, target: string) {
  if(process.env.ZX_UNIFIED_WORD==='1')return
  if (typeof file !== 'string' || !canDocWrite(wcId,file) || file === target) return
  const store = getProjectStore()
  const from = store.resolveChatForFile(file)
  const to = store.resolveChatForFile(target)
  if (store.loadChat(to.projectId,to.chatId,1).length) return
  for (const message of store.loadChat(from.projectId,from.chatId,200))
    store.appendChatMessage(to.projectId,to.chatId,message)
}

import { randomUUID as zxTicket } from 'node:crypto'

type ZxLink={path:string;digest:string;identity:string}
const zxGrants=new Map<string,ZxLink&{wc:number;doc?:string;linked:boolean}>()
function zxGrant(wc:number,source:ZxLink,doc?:string){
  const id=zxTicket()
  zxGrants.set(id,{wc,...source,doc,linked:doc!==undefined})
  while(zxGrants.size>128)zxGrants.delete(zxGrants.keys().next().value!)
  return id
}

async function zxIssueSources(wc:number,files:AttachmentAddResult){
  const accepted=[]
  const writing=files.accepted.filter(m=>/\.(docx|txt)$/i.test(m.name))
  try{zxCheckFiles(writing)}
  catch(error){
    return {accepted:files.accepted.filter(m=>!writing.includes(m)),
      rejected:[...files.rejected,error instanceof Error?error.message:'附件超限。']}
  }
  for(const meta of files.accepted){
    if(!/\.(docx|txt)$/i.test(meta.name)){
      // Other formats keep their existing send path. Only a picker grant can expose a binary preview.
      if(/\.(pdf|xlsx?|pptx?|doc)$/i.test(meta.name)&&meta.sizeBytes<=zxLimits.bytes){
        try{
          const {identity,digest}=await zxSourceBytes(meta.path)
          accepted.push({...meta,zxPreviewTicket:zxGrant(wc,{path:meta.path,identity,digest})})
          continue
        }catch{ /* Picking a readable text extract must not depend on binary preview. */ }
      }
      accepted.push(meta)
      continue
    }
    try{
      const {identity,digest}=await zxSourceBytes(meta.path)
      const ticket=zxGrant(wc,{path:meta.path,identity,digest})
      accepted.push({...meta,path:ticket,zxTicket:ticket,digest})
    }catch{
      for(const item of accepted)if('zxTicket' in item&&typeof item.zxTicket==='string')zxGrants.delete(item.zxTicket)
      return {accepted:files.accepted.filter(m=>!writing.includes(m)),
        rejected:[...files.rejected,meta.name+' 无法作为写作附件，本次写作附件均未添加。']}
    }
  }
  return {accepted,rejected:files.rejected}
}

async function zxSourceRequest(wc:number,file:string|null,request:{op:string;draft:string;workspace:string;ids?:string[];id?:string}){
  const current=zxDocs.get(wc)
  if(file&&(!current||current.file!==file||current.hash!==docDiskStates.get(wc)?.get(file)?.hash))throw Error('文档已变化。')
  if(!/^[a-f0-9-]{36}$/.test(request.draft))throw Error('无效草稿。')
  const {workspace}=request
  if(typeof workspace!=='string'||!workspace.trim()||workspace.length>256)throw Error('工作区未就绪。')
  const draft=JSON.stringify([workspace,'draft',request.draft])
  const doc=file?JSON.stringify([workspace,'file',current!.id]):draft
  const history=zxHistory()
  if(request.op==='sources-list'&&file){
    return history.sourceLinks(doc).map(link=>({
      name:basename(link.path),digest:link.digest,zxTicket:zxGrant(wc,link,doc)
    }))
  }
  function allowed(id:string){
    const grant=zxGrants.get(id)
    if(!grant||grant.wc!==wc||grant.doc&&grant.doc!==doc&&grant.doc!==draft)throw Error('附件已失效。')
    return grant
  }
  if(request.op==='sources-read'&&request.id){
    const grant=allowed(request.id)
    grant.doc=doc
    const data=await zxSourceBytes(grant.path,file??undefined)
    if(data.identity!==grant.identity||data.digest!==grant.digest||zxGrants.get(request.id)!==grant||
       file&&zxDocs.get(wc)!==current)throw Error('附件已变化，请重新添加。')
    return data.bytes.toString('base64')
  }
  if(request.op==='sources-bind'&&file&&Array.isArray(request.ids)&&request.ids.length<=zxLimits.files){
    const links=request.ids.map(allowed)
    history.setSourceLinks(doc,links.map(({path,identity,digest})=>({path,identity,digest})))
    // A pending chip has already been read to verify its file, but is not
    // a saved link. Removing a sibling must not revoke that pending ticket.
    for(const grant of links){grant.doc=doc;grant.linked=true}
    for(const [id,g] of zxGrants)if(g.wc===wc&&g.doc===doc&&g.linked&&!request.ids.includes(id))zxGrants.delete(id)
    return true
  }
  if(request.op==='sources-release'&&request.id){
    allowed(request.id)
    zxGrants.delete(request.id)
    return true
  }
  throw Error('附件操作无效。')
}

function zxRegisterHistory() {
  ipcMain.handle('docs:zx-save-map', async (event,request) => {
    if(tornDownWcIds.has(event.sender.id)||!request)throw Error('文档已关闭。')
    const {name,bytes,format,filename}=await zxMapFile(request,()=>new ZxMapZip())
    const picked=await saveDialog(event,{title:'保存思维导图',defaultPath:filename,filters:[{name,extensions:[format]}]})
    if(picked.canceled||!picked.filePath)return false
    if(!picked.filePath.toLowerCase().endsWith('.'+format))throw Error('文件后缀应为 .'+format)
    await atomicWriteFile(picked.filePath,bytes)
    return true
  })
  ipcMain.handle('docs:zx-history', async (event, request) => {
    const wc = event.sender.id
    if (tornDownWcIds.has(wc) || !request) throw Error('文档已关闭。')
    const {op,file} = request
    if (file !== null && (typeof file !== 'string' || !canDocWrite(wc,file))) throw Error('文档已切换。')
    if(process.env.ZX_WORD_EVIDENCE==='1'&&typeof op==='string'&&op.startsWith('sources-'))
      return zxSourceRequest(wc,file,request)
    const history = zxHistory()
    if(op==='document'){
      const current=zxDocs.get(wc)
      if(!current||current.file!==file||current.hash!==docDiskStates.get(wc)?.get(file)?.hash)throw Error('请重新打开文档。')
      return current.id
    }
    if (op === 'review-turns') {
      const hash = docDiskStates.get(wc)?.get(file)?.hash
      if (!hash || (request.hash && request.hash !== hash)) return []
      return history.reviewTurns(file, hash, request.spans)
    }
    throw Error('不支持的文档请求。')
  })
}
