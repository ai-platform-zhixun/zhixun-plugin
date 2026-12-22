import {resolve} from 'node:path'
const disk=JSON.stringify(resolve(import.meta.dirname,'../src/disk.ts').replaceAll('\\','/'))
export function withDisk(file,code,replace){
  const change=(from,to)=>{code=replace(code,from,to)}
  if(file.endsWith('/apps/docs/src/main/docs-main.ts')){
    const hook="  ipcMain.handle('docs:zx-resolve',(_,key:string)=>zxResolve(app.getPath('userData'),'docs',key))"
    change(hook,hook+"\n  ipcMain.handle('docs:zx-disk',(_,path)=>zxDisk(app.getPath('userData'),path))")
    change('    docDiskStates.set(wcId, states)','    docDiskStates.set(wcId, states)\n    zxTrack(filePath,hash)')
  }else if(file.endsWith('/apps/sheets/src/main/sheets-main.ts')){
    change('      zxNoteBook(path)',`      const openedBook=entry.sessions.get(result.sessionId)
      const digest=openedBook?.restoreTargetSha??openedBook?.sha256
      if(digest)zxTrack(path,digest)
      zxNoteBook(path)`)
    change('    if (!csvInPlace) zxNoteBook(targetPath)',`    if (!csvInPlace) {
      zxNoteBook(targetPath)
      const hash=await zxHash(targetPath).catch(()=>null)
      if(hash)zxTrack(targetPath,hash)
    }`)
    const guard='    // The CSV write-back gets the same external-change guard as restoreTarget;'
    change(guard,'    if(!csvInPlace)await zxProtect(targetPath)\n'+guard)
  }else if(file.endsWith('/apps/slides/src/main/slides-main.ts')){
    change('  await pushRecent(path)\n  slidesOpenedHook?.(wc, path)','  zxTrack(path,raw)\n  await pushRecent(path)\n  slidesOpenedHook?.(wc, path)')
    change('  atomicWriteVia(filePath, (tmp) => savePptxToFile(opened, tmp))',`  atomicWriteVia(filePath,async tmp=>{
    await savePptxToFile(opened,tmp)
    await zxProtect(filePath)
  })`)
    for(const target of ['filePath','session.path','r.filePath']){
      const save='await writeDeckFile(session.opened, '+target+')'
      change(save,save+'\n      zxTrack('+target+',await zxHash('+target+'))')
    }
  }else return code
  return 'import {inspectDisk as zxDisk,trackDisk as zxTrack,fileDigest as zxHash,protectDisk as zxProtect} from '+disk+'\n'+code
}
