import type {OfficeReply} from '../reply-transfer'

export type DeliveryService={
  registerOfficeDelivery(open:(payload:{file:File;source:string}|{reply:OfficeReply;beside?:true},navigation:AbortSignal,current:()=>boolean)=>Promise<void>,
    word?:(request:{key?:string;text?:string})=>Promise<unknown>):()=>void
}

export function chooseDelivery(name:string,signals:AbortSignal[]){
  return new Promise<'working'|'original'|undefined>(resolve=>{
    if(signals.some(signal=>signal.aborted))return resolve(undefined)
    const modal=document.createElement('dialog')
    modal.className='zx-reply-dialog zx-recovery-dialog'
    const title=document.createElement('strong'),detail=document.createElement('p'),footer=document.createElement('div')
    title.textContent='选择打开的版本'
    modal.setAttribute('aria-label',title.textContent)
    detail.textContent='“'+name+'”已有修改。打开交付版会新建一份副本。'
    const cancel=()=>finish()
    function finish(value?:'working'|'original'){
      signals.forEach(signal=>signal.removeEventListener('abort',cancel))
      modal.close()
      modal.remove()
      resolve(value)
    }
    function button(text:string,value?:'working'|'original'){
      const node=document.createElement('button')
      node.type='button'
      node.textContent=text
      node.onclick=()=>finish(value)
      footer.append(node)
    }
    button('取消')
    button('打开交付版','original')
    button('继续工作副本','working')
    modal.append(title,detail,footer)
    modal.oncancel=cancel
    document.body.append(modal)
    signals.forEach(signal=>signal.addEventListener('abort',cancel,{once:true}))
    try{modal.showModal()}catch{cancel()}
  })
}
