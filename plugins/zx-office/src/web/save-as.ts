import type {Kind,Recent} from '../home'

const formats={
  docs:['docx','wordprocessingml.document'],
  sheets:['xlsx','spreadsheetml.sheet'],
  slides:['pptx','presentationml.presentation']
} as const

export function saveName(kind:Kind,value:string){
  const [ext]=formats[kind]
  if(typeof value!=='string')throw Error('请输入文件名。')
  const name=value.trim(),dot=name.lastIndexOf('.')
  const base=dot<0?name:name.slice(0,dot)
  if(!base.trim()||base.length>155||/[. ]$/.test(base)||/[\\/:*?"<>|\x00-\x1f]/.test(name)||
     /^(?:aux|prn|nul|con|lpt[1-9]|com[1-9])(?:\.|$)/i.test(base))
    throw Error('请输入有效的文件名，不要包含路径。')
  if(dot>=0&&name.slice(dot+1).toLowerCase()!==ext)throw Error('请使用 .'+ext+' 格式。')
  return base+'.'+(dot<0?ext:name.slice(dot+1))
}

type Writer={write(blob:Blob):Promise<void>;close():Promise<void>;abort():Promise<void>}
type LocalHandle={name:string;createWritable():Promise<Writer>}
type Picker=(options:{suggestedName:string;excludeAcceptAllOption:boolean;types:{description:string;accept:Record<string,string[]>}[]})=>Promise<LocalHandle>

export async function pickLocal(name:string,picker:Picker){
  const ext=name.slice(-4).toLowerCase()
  const format=Object.values(formats).find(([suffix])=>suffix===ext)
  if(!format)throw Error('不支持的文件类型。')
  const mime='application/vnd.openxmlformats-officedocument.'+format[1]
  try{
    const handle=await picker({suggestedName:name,excludeAcceptAllOption:true,
      types:[{description:ext.toUpperCase(),accept:{[mime]:['.'+ext]}}]})
    if(!handle.name.toLowerCase().endsWith('.'+ext))throw Error('请保留原扩展名。')
    return handle
  }catch(error){
    if((error as Error)?.name==='AbortError')return null
    throw Error('无法选择本机位置，请保留原扩展名或取消勾选后下载副本。')
  }
}

export async function writeLocal(handle:LocalHandle,bytes:Blob){
  const writer=await handle.createWritable()
  try{
    await writer.write(bytes)
    await writer.close()
  }catch(error){
    await writer.abort().catch(()=>{})
    throw error
  }
}

type Choice={name:string;local?:LocalHandle}
export function chooseSaveAs(file:Recent){
  return new Promise<Choice|null>((resolve,reject)=>{
    const picker=(window as Window & {showSaveFilePicker?:Picker}).showSaveFilePicker?.bind(window)
    const modal=document.createElement('dialog')
    modal.className='zx-reply-dialog zx-recovery-dialog zx-save-as'
    modal.setAttribute('aria-label','另存为')
    const title=document.createElement('strong'),input=document.createElement('input')
    title.textContent='另存为'
    input.type='text'
    input.setAttribute('aria-label','新文件名')
    input.value=file.name.slice(0,-5).slice(0,150)+'-副本'+file.name.slice(-5)
    const description=document.createElement('p')
    description.textContent='在工作台创建独立文件。原文件和原会话保持不变。'
    const label=document.createElement('label'),local=document.createElement('input')
    local.type='checkbox'
    label.append(local,' 同时保存到本机')
    const error=document.createElement('p')
    error.setAttribute('role','alert')
    const footer=document.createElement('div'),cancel=document.createElement('button'),submit=document.createElement('button')
    cancel.textContent='取消'
    submit.textContent='另存为'
    cancel.type=submit.type='button'
    footer.append(cancel,submit)
    modal.append(title,description,input)
    if(picker)modal.append(label)
    modal.append(error,footer)
    document.body.append(modal)
    let choice:Choice|null=null
    modal.onclose=()=>{modal.remove();resolve(choice)}
    modal.oncancel=event=>{if(submit.disabled)event.preventDefault()}
    cancel.onclick=()=>modal.close()
    submit.onclick=async()=>{
      if(submit.disabled)return
      try{
        const name=saveName(file.kind,input.value)
        if(name.toLowerCase()===file.name.toLowerCase())throw Error('请使用不同于原文件的名称。')
        cancel.disabled=submit.disabled=input.disabled=local.disabled=true
        const handle=picker&&local.checked?await pickLocal(name,picker):undefined
        if(handle!==null)choice={name,local:handle}
        modal.close()
      }catch(cause){
        error.textContent=cause instanceof Error?cause.message:'请检查文件名。'
        cancel.disabled=submit.disabled=input.disabled=local.disabled=false
        input.focus()
      }
    }
    input.onkeydown=event=>{
      if(event.key==='Enter'&&!event.isComposing){event.preventDefault();submit.click()}
    }
    try{
      modal.showModal()
      input.focus()
      input.setSelectionRange(0,input.value.length-5)
    }catch{modal.remove();reject(Error('无法显示另存为窗口。'))}
  })
}
