/** The desktop component runs in the editor's React tree, including its body portal. */
import { useEffect, useState } from 'react'
import { ModelSelect } from '@zx-build/dsh/client/ui-model-selection/src/client/ModelSelect.tsx'
import { zh, type ModelKey } from '@zx-build/dsh/client/ui-model-selection/src/client/locales.ts'
import type { ModelDirectoryState } from '@zx-build/dsh/client/ui-model-selection/src/client/directory.ts'
import { createSnapshotStore } from '@zx-build/dsh/client/store/src/index.ts'
import { RemoteError } from '@zx-build/dsh/typert/protocol/src/remote-error.ts'
import { ICON_SYMBOLS, iconSymbolId } from '@zx-build/dsh/client/ui-primitives/src/icons/artwork.ts'
import type { ModelSelection } from '@zx-build/dsh/api/session-controller/src/types.ts'

const host = new URL(location.href).searchParams.get('zxHost')
type Scope = {doc:string;workspace:string;session:string}
type Catalog = Pick<ModelDirectoryState,'groups'|'current'|'failures'>
const translate = (key:string, args?:Record<string,unknown>) =>
  (zh[key as ModelKey]??key).replace(/\{(\w+)\}/g, (_,name)=>String(args?.[name]??''))

// Only trusted, bundled desktop artwork is used in the frame's sprite.
const symbols = (['check-outline','check-circle-outline','chevron-down-outline','chevron-right-outline',
  'close-fill','data-outline','warning-outline'] as const).map(glyph=>{
  const id=iconSymbolId(glyph,'regular')
  return ICON_SYMBOLS[id].replace('<svg ','<symbol id="'+id+'" ').replace('</svg>','</symbol>')
}).join('')

function request(scope:Scope|null|undefined, selection?:ModelSelection):Promise<Catalog>{
  return new Promise((resolve,reject)=>{
    if(!host)return reject(Error('请从智询打开文档工作台。'))
    const {port1,port2}=new MessageChannel()
    const timer=window.setTimeout(()=>{port1.close();reject(Error('模型操作超时，请重新打开菜单核对。'))},35000)
    port1.onmessage=({data})=>{
      window.clearTimeout(timer)
      port1.close()
      if(data?.value)resolve(data.value)
      else reject(Error(data?.error||'无法读取智询模型，请重试。'))
    }
    parent.postMessage({type:'zx-office:models',session:scope?.session,workspace:scope?.workspace,
      doc:scope?.doc,selection},host,[port2])
  })
}

/** Keep selection failures on the current menu and discard obsolete catalog reads. */
function editorDirectory(scope?:Scope|null){
  const directory=createSnapshotStore<ModelDirectoryState>({
    current:null,groups:[],failures:[],routable:null,status:'loading',pending:null,error:null,
  })
  let generation=0
  async function update(selection?:ModelSelection){
    const state=directory.getSnapshot()
    if(state.pending)return
    const ticket=++generation
    if(selection)directory.set({...state,pending:selection,status:'selecting',error:null})
    try{
      const result=await request(scope,selection)
      if(ticket!==generation)return
      const routable=result.groups.some(group=>group.id===result.current?.provider &&
        group.models.some(item=>item.id===result.current?.model))
      directory.set({...result,routable,status:'ready',pending:null,error:null})
      return {ok:true as const,value:undefined}
    }catch(error){
      if(ticket!==generation)return
      const message=error instanceof Error?error.message:'请重试。'
      directory.set({...state,pending:null,status:'error',error:message})
      if(selection)return {ok:false as const,error:new RemoteError('session/model-unavailable',message,selection)}
    }
  }
  return {directory,load:()=>{void update()},select:update}
}

/** Remount when the Word binding changes, without creating a conversation. */
export function OfficeModelPicker({locked,scope}:{locked:boolean;scope?:Scope|null}){
  const [models]=useState(()=>editorDirectory(scope))
  useEffect(()=>{
    if(locked)return
    const refresh=(event:MessageEvent)=>{
      if(event.source===parent&&event.origin===host&&event.data?.type==='zx-office:refresh-models')models.load()
    }
    models.load()
    window.addEventListener('message',refresh)
    return ()=>window.removeEventListener('message',refresh)
  },[models,locked])
  return <div className="zx-model" data-composer-card="">
    <svg aria-hidden="true" width="0" height="0" style={{position:'absolute'}} dangerouslySetInnerHTML={{__html:symbols}} />
    <ModelSelect {...models} locked={locked} available={true} t={translate}
      resolveText={text=>typeof text==='string'?text:text.zh??text.en}
      renderSlot={(_slot,_props,options)=>options?.fallback??null} />
  </div>
}
