// This function is embedded in the Linux bundle only. The native writers
// retain their encryption, serialization, calculation and timing policies.
export async function checkpoint(fs,path,source,write){
  const temp=path.dirname(source)
  const draft=path.join(temp,'.draft')
  if(!/^\.editing-[a-f0-9-]{36}$/.test(path.basename(temp))||
     path.basename(source)!==path.basename(path.dirname(temp)))throw Error('Invalid recovery scope')
  // Keep the directory inode alive until the writer finishes. A successful
  // save rotates this directory, invalidating any older serialization.
  const generation=fs.openSync(draft,fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW)
  let stage
  try{
    stage=fs.mkdtempSync(path.join(temp,'.writing-'))
    const file=path.join(stage,path.basename(source))
    await write(file)
    if(!fs.existsSync(draft))return
    const current=fs.lstatSync(draft,{bigint:true})
    const started=fs.fstatSync(generation,{bigint:true})
    if(!current.isDirectory()||current.ino!==started.ino||current.dev!==started.dev)return
    fs.renameSync(file,path.join(draft,path.basename(source)))
  }finally{
    fs.closeSync(generation)
    if(stage)fs.rmSync(stage,{recursive:true,force:true})
  }
}

export function linuxCheckpoints(code){
  const hooks=[
    ['await atomicWriteFile$1(recoveryPathFor$1(filePath), bytes2);','filePath','atomicWriteFile$1(out, bytes2)'],
    ['await writeWorkbookTo(entry2.client, session, request2, recoveryPathFor(recoveryKey));','recoveryKey','writeWorkbookTo(entry2.client, session, request2, out)'],
    ['await writeDeckFile(session.opened, target2);','session.path','writeDeckFile(session.opened, out)']
  ]
  for(const [hook,source,writer] of hooks){
    if(code.split(hook).length!==2)throw Error('Unexpected Linux checkpoint hook '+source)
    code=code.replace(hook,()=>`await zxCheckpoint(node_fs,path,${source},out=>${writer});`)
  }
  return code+'\n'+checkpoint.toString().replace('function checkpoint(','function zxCheckpoint(')+'\n'
}
