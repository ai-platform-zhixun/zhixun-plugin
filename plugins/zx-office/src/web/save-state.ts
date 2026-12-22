type Editor={
  state:{path?:string;ready:boolean;dirty:boolean;writing?:boolean}
  changes:EventTarget
  problem:string
}

// Slides can reply to the save command before React publishes its next state.
// Never clear dirty on the parent's behalf or let a replacement document satisfy the wait.
export function confirmedSave(editor:Editor,path:string,timeout=5000){
  return new Promise<void>((resolve,reject)=>{
    function finish(message?:string){
      clearTimeout(timer)
      editor.changes.removeEventListener('state',check)
      if(message)reject(Error(message))
      else resolve()
    }
    function check(){
      const {ready,dirty,writing,path:current}=editor.state
      if(editor.problem||!ready||path!==current)return finish('文件或连接已变化，请核对保存结果。')
      if(writing)return finish('写作仍在进行，请完成后再保存。')
      if(!dirty)finish()
    }
    const timer=setTimeout(()=>finish('仍有未保存的修改，请核对后再保存。'),timeout)
    editor.changes.addEventListener('state',check)
    check()
  })
}
