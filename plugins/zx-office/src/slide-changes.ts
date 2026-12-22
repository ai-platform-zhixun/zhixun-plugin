type Shape = {
  type:string; sourceId:string; durableId?:string; decoration?:boolean
  text?:{lines?:readonly {runs:readonly {text:string}[]}[]}
  children?:readonly Shape[]
}
type Page = {partPath?:string; nodes:readonly Shape[]; background:unknown; hidden?:boolean}
export type SlideChange = {
  part?:string; element?:string; page:number; kind:string; before?:string; after?:string
}

const idOf=(node:Shape)=>node.durableId||node.sourceId
export type SlideMark={part:string;ids:string[];label:string}

/** Resolve apply_ops references against the deck as it stood at dispatch. */
export function slideMarks(pages:readonly Page[],input:Record<string,unknown>):SlideMark[]{
  if(input.dry_run===true)return []
  const groups=new Map<string,Set<string>>()
  const ops=Array.isArray(input.ops)?input.ops:[{target:{slide:input.slideIndex,el:input.sourceId}}]
  for(const op of ops){
    const target=op?.target
    if(typeof target?.el!=='string')continue
    const page=Number.isInteger(target.slide)?pages[target.slide]:pages.find(p=>{
      const path=p.partPath
      if(!path)return false
      return target.slide==='s_'+(/slide(\d+)\.xml$/.exec(path)?.[1]??path.replace(/[^a-zA-Z0-9]/g,'_'))
    })
    if(!page?.partPath)continue
    const matches=(n:Shape)=>n.sourceId===target.el||n.durableId===target.el
    const node=page.nodes.find(matches)??page.nodes.map(n=>n.children?.find(matches)).find(Boolean)
    if(!node||node.decoration)continue
    if(!groups.has(page.partPath))groups.set(page.partPath,new Set())
    groups.get(page.partPath)!.add(node.sourceId)
  }
  return [...groups].map(([part,ids])=>({part,ids:[...ids],label:'智询正在修改'}))
}
function caption(node:Shape){
  const text=node.text?.lines?.map(line=>line.runs.map(run=>run.text).join('')).join(' ').trim()
  return text||({picture:'图片',table:'表格',chart:'图表',group:'组合',shape:'形状'} as Record<string,string>)[node.type]||'对象'
}
function title(page:Page){
  const shape=page.nodes.find(n=>!n.decoration&&n.text?.lines?.length)
  return shape?caption(shape):undefined
}

/** Match native page parts first. An inserted page must not make the following pages look edited. */
export function slideChanges(before:readonly Page[],after:readonly Page[]):SlideChange[]{
  const result:SlideChange[]=[]
  const old=new Map(before.map((page,i)=>[page.partPath||'@'+i,page]))
  const present=new Set(after.map((page,i)=>page.partPath||'@'+i))
  const order=[...old.keys()].filter(key=>present.has(key))
  let cursor=0
  after.forEach((page,i)=>{
    const previous=old.get(page.partPath||'@'+i)
    const base={page:i+1,part:page.partPath}
    if(!previous){
      const heading=page.nodes.find(n=>!n.decoration&&n.text?.lines?.length)
      result.push({...base,kind:'新增页',element:heading&&idOf(heading),after:title(page)})
      return
    }
    if(order[cursor++]!==page.partPath&&page.partPath)result.push({...base,kind:'调整页序',after:title(page)})
    if(previous===page)return
    if(previous.hidden!==page.hidden||JSON.stringify(previous.background)!==JSON.stringify(page.background))
      result.push({...base,kind:'页面设置',after:title(page)})
    const shapes=new Map(previous.nodes.filter(n=>!n.decoration).map(n=>[idOf(n),n]))
    for(const node of page.nodes){
      if(node.decoration)continue
      const element=idOf(node)
      const prior=shapes.get(element)
      shapes.delete(element)
      if(!prior)result.push({...base,element,kind:'新增对象',after:caption(node)})
      else if(prior!==node&&JSON.stringify(prior)!==JSON.stringify(node)){
        const left=caption(prior),right=caption(node)
        result.push({...base,element,kind:left===right?'对象或版式':'修改对象',before:left===right?undefined:left,after:right})
      }
    }
    for(const node of shapes.values())result.push({...base,kind:'删除对象',before:caption(node)})
  })
  before.forEach((page,i)=>{
    if(!present.has(page.partPath||'@'+i))result.push({page:i+1,kind:'删除页',before:title(page)})
  })
  return result
}

export function slideLocation(pages:readonly Page[],change:SlideChange){
  if(!change.part)return null
  const index=pages.findIndex(p=>p.partPath===change.part)
  if(index<0)return null
  const shape=change.element?pages[index]!.nodes.find(n=>idOf(n)===change.element):undefined
  if(change.element&&!shape)return null
  return {index,ids:shape?[shape.sourceId]:[]}
}
