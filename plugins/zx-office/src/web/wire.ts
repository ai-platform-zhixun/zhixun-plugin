import {slidePicture} from './word-files.ts'
import type {FileChats} from './chats.ts'
import {slideActionAllowed,streamAllowed,type Assistant} from './assistant.ts'
import {WebSocket} from 'ws'
import {decodeFrame,encodeFrame} from '@office/wire'
import type {Kind} from './access.ts'

type Frame={t:string,id?:string|number,channel:string,args:unknown[],value?:unknown,error?:string,ok?:boolean}
const common=new Set(['app:get-language','app:get-theme','app:get-document-theme','app:get-auto-save-default','app:get-author-name','app:get-ai-panel-prefs'])
const allowed={
  docs:new Set(['docs:consume-ai-doc-content','docs:consume-headless-export','docs:font-metrics','docs:font-aliases','docs:system-locale','docs:consume-pending-open','docs:consume-new-blank','docs:write-recovery','docs:save','docs:open-path','docs:password-intent-revision','docs:discard-password-intents']),
  sheets:new Set(['sheets:has-queued-workbook','workbook:select','sheets:consume-new-blank','sheets:consume-headless-export',...('write-recovery read-redactions list-connections reopen read-range read-formulas read-row-outline read-media read-pivot-definition read-slicer-state find-cells recalc save save-edits-begin save-edits-chunk save-edits-abort close pending-edits').split(' ').map(x=>'workbook:'+x)]),
  slides:new Set(('get-layouts private-font-faces get-transition get-animations get-comments get-sections get-notes set-notes consume-pending-open consume-headless-export font-catalog font-missing is-dirty get-slide-size save edit-text set-element-font set-element-paragraph-format find-replace set-slide-layout set-slide-size edit-transform cancel-transform-preview insert-shape insert-text-box add-slide delete-slide move-slide duplicate-slide undo redo').split(' ').map(x=>'slides:'+x)),
}

function mapValues(value:unknown,from:string,to:string):unknown {
  if(typeof value==='string')return value===from?to:value
  if(!value || typeof value!=='object'||ArrayBuffer.isView(value))return value
  if(Array.isArray(value))return value.map(item=>mapValues(item,from,to))
  return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,mapValues(item,from,to)]))
}

export function connect(browser:WebSocket,engine:WebSocket,kind:Kind,path:string,id:string,authorized:()=>boolean,publish:()=>Promise<void>,assistant?:Assistant,chats?:FileChats) {
  const virtual='/office/'+id
  let selected=false
  const writes=new Set<string|number>()
  const stop=()=>{for(const socket of [browser,engine])if(socket.readyState<2)socket.close()}
  browser.pause()
  engine.once('open',()=>browser.resume())
  for(const socket of [browser,engine]){
    socket.on('error',stop)
    socket.on('close',stop)
  }
  browser.on('message',(bytes:Buffer,binary:boolean)=>{
    if(!authorized())return stop()
    try {
      const frame=decodeFrame<Frame>(binary?bytes:bytes.toString())
      const {channel,t,args}=frame
      const save=frame.args?.[0] as {mode?:string,targetPath?:unknown}|undefined
      if(t!=='invoke' && t!=='send')return
      if(assistant&&chats&&t==='invoke'&&kind!=='docs'&&channel.startsWith('project:')&&Array.isArray(args)&&args.length===1){
        try{
          const value=chats.request(kind,id,channel,args[0] as Record<string,unknown>)
          browser.send(encodeFrame({t:'reply',id:frame.id,ok:true,value}))
        }catch{
          browser.send(encodeFrame({t:'reply',id:frame.id,ok:false,error:'此文件的会话不可用。'}))
        }
        return
      }
      if(t==='invoke'&&kind==='docs'&&channel==='docs:zx-history'&&Array.isArray(args)){
        const request=args[0] as {op:string,file:string,hash?:string,spans?:unknown[]}
        if(request?.op==='review-turns'&&request.file===virtual&&args.length===1){
          // The engine also checks the current disk hash and validates every span.
          engine.send(encodeFrame({t,channel,id:frame.id,args:[{
            op:request.op,file:path,hash:request.hash,spans:request.spans
          }]}))
          return
        }
        if(request?.op==='document'&&request.file===virtual){
          browser.send(encodeFrame({t:'reply',id:frame.id,ok:true,value:id.slice(0,-5)}))
          return
        }
      }
      if(kind==='slides'&&Array.isArray(args)&&(
        t==='invoke'&&channel==='slides:get-render-slides'&&!args.length||
        t==='send'&&channel==='slides:autosave-pref'&&args.length===1&&typeof args[0]==='boolean')){
        engine.send(encodeFrame({t,channel,id:frame.id,args}))
        return
      }
      if(kind==='slides'&&channel==='slides:add-image-bytes'&&t==='invoke'&&Array.isArray(args)&&slidePicture(args)){
        engine.send(encodeFrame({t,channel,id:frame.id,args}))
        return
      }
      if(assistant&&kind==='slides'&&t==='invoke'&&Array.isArray(args)&&slideActionAllowed(channel,args)){
        engine.send(encodeFrame({t,channel,id:frame.id,args}))
        return
      }
      if(assistant&&t==='invoke'&&Array.isArray(args)&&
         (channel==='ai:get-settings'&&args.length===0||streamAllowed(kind,channel,args,assistant.run(id)))){
        engine.send(encodeFrame({t,channel,id:frame.id,args}))
        return
      }
      if(t==='invoke'&&['slides:recent','docs:recent','kb:list','ai:get-settings'].includes(channel)){
        browser.send(encodeFrame({t:'reply',id:frame.id,ok:true,value:channel==='ai:get-settings'?{}:[]}))
        return
      }
      if(channel==='user:display-name'||channel==='slides:clipboard-probe'){
        browser.send(encodeFrame({t:'reply',id:frame.id,ok:true,value:channel==='user:display-name'?'':false}))
        return
      }
      if(!Array.isArray(args)||channel==='workbook:select'&&selected||!common.has(channel)&&!allowed[kind].has(channel) ||
        ['docs:save','docs:open-path','workbook:reopen'].includes(channel)&&args[0]!==virtual ||
        channel==='docs:write-recovery'&&(t!=='invoke'||args.length!==2||args[0]!==virtual)||
        channel==='workbook:write-recovery'&&(t!=='invoke'||args.length!==1||!selected||save?.mode!=='save'||save.targetPath!==undefined)||
        channel==='workbook:save' && (save?.mode!=='save'||save.targetPath!==undefined)){
        if(process.env.ZX_CHANNEL_TRACE==='1' && /^[a-z:-]+$/.test(channel))console.log('blocked',channel)
        if(t==='invoke')browser.send(encodeFrame({t:'reply',id:frame.id,ok:false,error:'此操作需要桌面版或额外授权'}))
        return
      }
      if(frame.id!==undefined&&writes.has(frame.id))return stop()
      if(['docs:save','workbook:save','slides:save'].includes(channel)){
        if(t!=='invoke'||frame.id===undefined)return
        if(writes.size){
          browser.send(encodeFrame({t:'reply',id:frame.id,ok:false,error:'正在保存，请稍后再试。'}))
          return
        }
        writes.add(frame.id)
      }
      if(channel==='workbook:select')selected=true
      engine.send(encodeFrame({t,channel,id:frame.id,args:mapValues(args,virtual,path)}))
    }catch{stop()}
  })
  engine.on('message',async(bytes:Buffer,binary:boolean)=>{
    if(!authorized())return stop()
    try{
      const frame=decodeFrame<Frame>(binary?bytes:bytes.toString())
      if(frame.t!=='reply'&&frame.t!=='event')return
      if(frame.t==='reply'&&frame.id!==undefined&&writes.has(frame.id)){
        try{
          const value=frame.value as {ok?:boolean;success?:boolean}|undefined
          if(frame.ok!==false&&!frame.error&&value?.ok!==false&&value?.success!==false&&frame.value!==false)await publish()
        }catch{
          frame.ok=false
          frame.value=undefined
          frame.error='保存失败'
        }finally{writes.delete(frame.id)}
        if(!authorized())return stop()
      }
      if(frame.error)frame.error='编辑操作未完成，请检查文件和连接。'
      browser.send(encodeFrame(mapValues(frame,path,virtual)))
    }catch{stop()}
  })
}
