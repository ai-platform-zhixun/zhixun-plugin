const writing = [
  ['写工作汇报','请写一份工作汇报，说明进展、存在的问题和下一步安排。'],
  ['起草通知','请起草一份通知，写清通知对象、办理事项、时间和具体要求。'],
  ['拟一份请示','请起草一份请示，写明事由、依据和需要批准的事项。'],
]
const materials = [
  ['根据材料写汇报','请根据所附材料写一份工作汇报，提炼进展、问题和下一步安排。'],
  ['整理会议纪要','请根据所附材料整理会议纪要，区分讨论意见和会议决定，列明已确定的责任人和期限。'],
  ['提炼汇报提纲','请根据所附材料列一份汇报提纲，突出结论、依据和需要协调的事项。'],
]
const tasks = (rows:string[][]) => rows.map(([label,request])=>({
  label, prompt:request+'只用已提供的事实，缺少必要信息时先问我。'
}))
const blank=tasks(writing)
const attached=tasks(materials)
export function starters(selection:boolean,minutes:boolean,empty:boolean,files:boolean,edits:string[]){
  if(empty&&!selection&&!minutes)return files?attached:blank
  const labels=selection?['润色选中文字','精简选中文字，保留关键事实','解释选中文字','只给选中文字的修改建议']
    :minutes?['根据材料起草纪要，填入当前模板','核对会议决定的依据，先不改正文','还有哪些没填']:edits
  return labels.map(label=>({label,prompt:label}))
}

// Only replace the previous unedited prefix. Keep everything the employee typed.
export function applyStarter(input:string,prompt:string,previous?:string){
  const notes=previous&&(input===previous||input.startsWith(previous+'\n'))
    ?input.slice(previous.length+1):input
  return notes?prompt+'\n'+notes:prompt
}

export function titleFont(families:readonly string[]){
  return ['方正小标宋简体','方正小标宋_GBK','小标宋','FZXiaoBiaoSong-B05S'].find(name=>families.includes(name))??'宋体'
}

// Only called when constructing a new ordinary DOCX, before the editor parses it.
export function writingStyles(xml:string,families:readonly string[]){
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
  const title=titleFont(families)
  function format(props:Element,family:string,size:number,bold=false){
    if(!props)throw Error('空白文档缺少字体样式。')
    const field=(key:string,attrs:Record<string,string>)=>{
      const el=doc.createElementNS(ns,'w:'+key)
      for(const [name,value] of Object.entries(attrs))el.setAttributeNS(ns,'w:'+name,value)
      return el
    }
    const latin=family==='仿宋'?'Times New Roman':family
    props.replaceChildren(field('rFonts',{ascii:latin,hAnsi:latin,eastAsia:family}),
      ...(bold?[field('b',{})]:[]),field('sz',{val:String(size*2)}),field('szCs',{val:String(size*2)}))
  }
  format(doc.getElementsByTagNameNS(ns,'rPrDefault')[0].getElementsByTagNameNS(ns,'rPr')[0],'仿宋',16)
  for(const style of doc.getElementsByTagNameNS(ns,'style')){
    const id=style.getAttributeNS(ns,'styleId')??''
    const props=style.getElementsByTagNameNS(ns,'rPr')[0]
    if(id==='Title')format(props,title,22,title==='宋体')
    if(/^Heading[1-6]$/.test(id))format(props,id==='Heading1'?'黑体':id==='Heading2'?'楷体':'仿宋',16)
  }
  return new XMLSerializer().serializeToString(doc)
}

// Original documents and professional masters are never registered here.
export const newWritingStyles=new WeakSet<object>()
type Block={type:string,attrs?:Record<string,unknown>}
export function formatDraft<T extends Block>(nodes:T[],ordinary:boolean){
  if(!ordinary||nodes[0]?.type!=='docHeading'||nodes[0].attrs?.level!==1||
    nodes.slice(1).some(node=>node.type==='docHeading'&&node.attrs?.level===1))return nodes
  return nodes.map((node,index)=>{
    if(node.type!=='docHeading')return node
    if(!index)return {...node,type:'docParagraph',attrs:{...node.attrs,styleId:'Title',align:'center'}}
    const level=Math.max(1,Number(node.attrs?.level)-1)
    return {...node,attrs:{...node.attrs,level,styleId:'Heading'+level}}
  })
}
