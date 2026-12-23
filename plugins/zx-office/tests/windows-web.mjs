// Native Windows test supervisor. The installed plugin owns its real Electron process.
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import {readdir,copyFile,rename,stat} from 'node:fs/promises'

const [, ,plugin,models,mode]=process.argv
const files=join(process.env.ZX_OFFICE_DATA,'files')
const input=createInterface({input:process.stdin})
let child,stopping=false
function start(){
  stopping=false
  child=fork(join(import.meta.dirname,mode==='hosted'?'linux-office-host.mjs':'standalone-web.mjs'),
    [plugin,models,'offline'],{windowsHide:true})
  child.once('exit',code=>{
    if(!stopping){process.exitCode=code||1;input.close();process.stdin.destroy()}
  })
}
async function stop(){
  if(!child.connected)return
  stopping=true
  const exited=once(child,'exit')
  child.send('stop')
  const timeout=setTimeout(()=>child.kill(),15000)
  try{
    const [code]=await exited
    if(code!==0)throw Error('Windows service disposal failed')
  }finally{clearTimeout(timeout)}
}
try{
  start()
  for await(const cmd of input){
    if(cmd==='restart'){
      await stop()
      process.env.ZX_WORD_EVIDENCE='0'
      start()
    }else if(cmd==='withdraw-test-skill'){
      child.send('withdraw')
    }else if(cmd==='check-drafts'){
      for(const path of await readdir(files,{recursive:true})){
        const match=path.match(/[\\/]\.draft[\\/][a-f0-9-]{36}\.(docx|xlsx|pptx)$/)
        if(match&&(await stat(join(files,path))).size)console.log('draft-'+match[1])
      }
      console.log('draft-end')
    }else if(/^replace-[0-9a-f-]{36}\.(docx|xlsx|pptx)$/.test(cmd)){
      const id=cmd.slice(8),dir=join(files,id)
      await copyFile(join(dir,'original'),join(dir,'test-change'))
      await rename(join(dir,'test-change'),join(dir,id))
    }else break
  }
}finally{
  input.close()
  await stop()
}
