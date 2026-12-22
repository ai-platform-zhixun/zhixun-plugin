import {boundProfile,profileFor,type Binding,type Pack} from './office-policy.ts'
export type Catalog={bindings?:Binding[];entries:{name:string;description:string}[];hidden:string[];unavailable:boolean}
type Fields={name?:string;toggle?:string;query?:string;select?:string[]}
type Context={packs:Pack[];current:()=>string|undefined}
let context:Context|undefined

export function bindWordTemplates(packs:Pack[],current:Context['current']){
  const active={packs,current}
  context=active
  return ()=>{if(context===active)context=undefined}
}

export const currentTemplate=()=>context?.current()

export async function askOffice<T>(fields:Fields):Promise<T>{
  const profile=profileFor(fields.name)
  if(fields.toggle!==undefined||fields.query!==undefined||fields.name!==undefined&&!profile)return send<T>(fields)
  const active=context
  const template=active?.current()
  const catalog=await send<Catalog>({})
  const bound=active&&active===context&&template===active.current()&&boundProfile(active.packs,catalog.bindings??[],template)
  if(profile){
    if(!bound||bound.name!==fields.name||catalog.hidden.includes(bound.name))throw Error('当前文档未启用此模板。')
    return bound.body as T
  }
  if(bound)catalog.entries.push({name:bound.name,description:bound.description})
  return catalog as T
}

function send<T>(fields:Fields):Promise<T>{
  const origin=new URL(location.href).searchParams.get('zxHost')
  if(!origin||parent===window)return Promise.reject(Error('请从文档工作台打开。'))
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID()
    const done=()=>{clearTimeout(timer);window.removeEventListener('message',receive)}
    const receive=(e:MessageEvent)=>{
      if(e.origin!==origin||e.source!==parent||e.data?.type!=='zx-skills-result'||e.data.id!==id)return
      done()
      if(e.data.error)reject(Error(e.data.error))
      else resolve(e.data.value)
    }
    const timer=setTimeout(()=>{done();reject(Error('技能请求超时。'))},fields.query?14000:10000)
    window.addEventListener('message',receive)
    parent.postMessage({type:'zx-skills',id,...fields},origin)
  })
}
