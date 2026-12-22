// Compiled into each editor. Its frame may be hidden while the home page is active.
function askSwitch(id:unknown,name:string,named:boolean){
  const origin=new URL(location.href).searchParams.get('zxHost')
  if(!origin||parent===window)return 'cancel'
  return new Promise<unknown>(resolve=>{
    const {port1,port2}=new MessageChannel()
    const finish=(choice:unknown)=>{clearTimeout(timer);port1.close();resolve(choice)}
    const timer=setTimeout(()=>finish('cancel'),240000)
    port1.onmessage=e=>finish(e.data)
    parent.postMessage({type:'zx-office:switch',id,name,named},origin,[port2])
  })
}
