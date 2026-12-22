// Compiled into the shared Word and Sheets main process. Model selection lives in the host.
const zxModelPort = Number(process.env.ZX_MODEL_PORT)
const zxSecret = process.env.ZX_MODEL_SECRET
delete process.env.ZX_MODEL_SECRET
const zxStreams = new Map<string,AbortController>()
async function zxModel(request: AiStreamRequest & {zxEditor?:string}, signal:AbortSignal, send:(chunk:AiStreamChunk)=>void) {
  const {requestId,system,messages,tools,maxTokens,zxEditor,zxModelTurn,zxRun,zxSlides,zxSelectionOnly,zxNoHistory,zxAssessment}=request as AiStreamRequest & {zxEditor?:string;zxModelTurn?:string;zxRun?:string;zxSlides?:boolean;zxSelectionOnly?:boolean;zxNoHistory?:boolean;zxAssessment?:unknown}
  const response=await fetch('http://127.0.0.1:'+zxModelPort+'/model',{
    method:'POST',headers:{authorization:'Bearer '+zxSecret,'content-type':'application/json'},
    redirect:'error',signal,body:JSON.stringify({system,messages,tools,maxTokens,zxEditor,zxModelTurn,zxRun,zxSlides,zxSelectionOnly,zxNoHistory,zxAssessment})
  })
  if(!response.ok||!response.body)throw Error('智询模型连接失败')
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
  let line=''
  try {
    for(;;) {
      const part=await reader.read()
      if(part.done)throw Error('智询连接中断')
      const lines=(line+part.value).split('\n')
      line=lines.pop()!
      for(const json of lines) {
        const event=JSON.parse(json)
        send({...event,requestId})
        if(event.type==='error'||event.type==='done')return
      }
    }
  } finally { await reader.cancel().catch(()=>{}) }
}

export function registerAiIpc():void {
  ipcMain.handle('ai:get-settings',()=>{
    // A non-secret compatibility profile for the editor's model availability check.
    const settings=defaultAiSettings()
    settings.provider='custom'
    settings.gskToolsEnabled=false
    settings.providers.custom={...settings.providers.custom,model:'智询默认模型',apiKey:'host',baseUrl:'http://127.0.0.1'}
    return settings
  })
  ipcMain.handle('ai:stream',async(event,request:AiStreamRequest)=>{
    const {requestId}=request
    const id=event.sender.id+':'+requestId
    const controller=new AbortController()
    zxStreams.get(id)?.abort()
    zxStreams.set(id,controller)
    const unwatch=abortOnDestroyed(event.sender,controller)
    const send=(chunk:AiStreamChunk)=>{
      if(!event.sender.isDestroyed() && zxStreams.get(id)===controller)event.sender.send('ai:stream-chunk',chunk)
    }
    try { await zxModel(request,controller.signal,send) }
    catch {send(controller.signal.aborted?{requestId,type:'done'}:{requestId,type:'error',error:'智询模型连接中断，请重试。'})}
    finally {unwatch();if(zxStreams.get(id)===controller)zxStreams.delete(id)}
  })
  ipcMain.handle('ai:stream-cancel',(event,requestId:string)=>zxStreams.get(event.sender.id+':'+requestId)?.abort())
  ipcMain.handle('ai:chat',async(event,request:AiChatRequest & {zxEditor?:string})=>{
    const controller=new AbortController()
    const unwatch=abortOnDestroyed(event.sender,controller)
    let content='',error=''
    try {
      await zxModel({requestId:'chat',zxEditor:request.zxEditor,settings:request.settings,system:request.system,messages:[{role:'user',text:request.user}]},
        controller.signal,c=>{if(c.type==='delta')content+=c.text??'';if(c.type==='error')error=c.error??'模型请求失败'})
      return error?{ok:false,error}:{ok:true,content}
    } catch {return {ok:false,error:'智询模型连接中断，请重试。'}}
    finally {unwatch()}
  })
}
