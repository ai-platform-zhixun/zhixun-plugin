export type Topic = {label:string; block?:number; children?:Topic[]}
export type Direction = 'right' | 'down'
export type Box = {id:string; label:string; lines:string[]; x:number; y:number; w:number; h:number; depth:number}
export type Diagram = {width:number; height:number; boxes:Box[]; edges:string[]}

export function checkedTree(input:unknown):Topic {
  let count=0
  function visit(value:unknown,depth:number):Topic {
    if(++count>120||depth>5||!value||typeof value!=='object')throw Error('导图最多支持 120 个节点、6 层。')
    const {label,children,block}=value as Topic
    if(typeof label!=='string'||!label.trim()||label.length>60||/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(label))
      throw Error('节点文字需为 1 至 60 个有效字符。')
    if(children!==undefined&&(!Array.isArray(children)||children.length>119))throw Error('导图分支无效。')
    return {label:label.trim().toWellFormed(),...(Number.isSafeInteger(block)?{block}:{}),
      ...(children?.length?{children:children.map(child=>visit(child,depth+1))}:{})}
  }
  return visit(input,0)
}

export const topicAt=(root:Topic,id:string)=>id.split('.').slice(1).reduce((node,i)=>node.children![Number(i)],root)
export function xml(s:string){
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
    .replaceAll('\n','&#10;').replaceAll('\r','&#13;').replaceAll('\t','&#9;')
}

// Conservative advances also cover the fallback CJK font when rasterizing a standalone SVG.
function box(node:Topic,id:string,depth:number,maxWidth:number):Box {
  const lines:string[]=[]
  let line='',width=0,widest=0
  for(const c of node.label.replace(/\s/g,' ')){
    const advance=/[a-z0-9 .,]/.test(c)?11:18
    if(width+advance>maxWidth-24){lines.push(line);line='';width=0}
    line+=c
    width+=advance
    widest=Math.max(widest,width)
  }
  lines.push(line)
  return {id,label:node.label,lines,x:0,y:0,w:Math.max(78,widest+24),h:lines.length*22+14,depth}
}

export function layout(root:Topic,direction:Direction='right',folded=new Set<string>()):Diagram {
  const down=direction==='down'
  const boxes:Box[]=[],edges:string[]=[]
  function measure(node:Topic,id:string,depth:number):Branch {
    const b=box(node,id,depth,202)
    const children=folded.has(id)?[]:(node.children??[]).map((child,i)=>measure(child,id+'.'+i,depth+1))
    const span=Math.max(down?b.w:b.h,children.reduce((sum,k)=>sum+k.span+14,-14))
    return {b,children,span}
  }
  type Branch={b:Box;children:Branch[];span:number}
  function place({b,children,span}:Branch,start:number,offset:number){
    const center=start+span/2
    b.x=down?center-b.w/2:offset
    b.y=down?offset:center-b.h/2
    boxes.push(b)
    let next=center-children.reduce((sum,k)=>sum+k.span+14,-14)/2
    for(const child of children){
      place(child,next,offset+(down?b.h:b.w)+32)
      const to=child.b
      const x=b.x+b.w,y=b.y+b.h
      edges.push(down
        ? 'M'+center+' '+y+'v16H'+(to.x+to.w/2)+'v16'
        : 'M'+x+' '+center+'h16V'+(to.y+to.h/2)+'h16')
      next+=child.span+14
    }
  }
  place(measure(root,'0',0),12,12)
  return {boxes,edges,width:Math.ceil(Math.max(...boxes.map(b=>b.x+b.w))+12),
    height:Math.ceil(Math.max(...boxes.map(b=>b.y+b.h))+12)}
}

// A wide tree cannot be shrunk indefinitely. Keep whole labels, repeat the
// ancestor chain at each break and use indented connectors on dense pages.
export function printMaps(root:Topic,direction:Direction,width=556,height=736):Diagram[]{
  const fits=(d:Diagram)=>d.width<=width&&d.height<=height
  for(const dir of [direction,direction==='right'?'down':'right'] as const){
    const diagram=layout(root,dir)
    if(fits(diagram))return [diagram]
  }
  // Prefer full diagrams on each page, splitting only between top-level topics.
  const children=root.children??[]
  if(children.length>1){
    const split:Diagram[]=[]
    let group:Topic[]=[]
    for(const child of children){
      const candidate=layout({...root,children:[...group,child]})
      if(group.length&&!fits(candidate)){
        split.push(layout({...root,children:group}))
        group=[]
      }
      group.push(child)
    }
    split.push(layout({...root,children:group}))
    if(split.every(fits))return split
  }
  const pages:Diagram[]=[]
  let page:Diagram
  function start(){
    page={boxes:[],edges:[],width,height:12}
    pages.push(page)
  }
  function append(b:Box,parent?:Box){
    b.y=page.height
    if(parent)page.edges.push('M'+(b.x-16)+' '+(parent.y+parent.h)+'V'+(b.y+b.h/2)+'h16')
    page.boxes.push(b)
    page.height+=b.h+12
  }
  function walk(node:Topic,id:string,parents:Box[]){
    const depth=parents.length,x=12+28*depth
    const b=box(node,id,depth,width-x-12)
    b.x=x
    if(page.height+b.h+12>height){
      start()
      for(const ancestor of parents)append({...ancestor},page.boxes.at(-1))
      if(page.height+b.h+12>height)throw Error('页面太小，请加宽正文区域或导出导图文件。')
    }
    const parent=depth?page.boxes.findLast(item=>item.depth===depth-1):undefined
    append(b,parent)
    node.children?.forEach((child,i)=>walk(child,id+'.'+i,[...parents,b]))
  }
  start()
  walk(root,'0',[])
  return pages
}

export function svgText(d:Diagram){
  const nodes=d.boxes.map(b=>{
    const title=b.lines.map((line,i)=>'<text x="'+(b.x+b.w/2)+'" y="'+(b.y+24+i*22)+'">'+xml(line)+'</text>').join('')
    return '<g fill="'+(b.depth?'#153452':'white')+'"><rect x="'+b.x+'" y="'+b.y+'" width="'+b.w+'" height="'+b.h+
      '" rx="8" stroke="'+(b.depth?'#94b5db':'#285fad')+'" fill="'+(b.depth?'#f0f6ff':'#285fad')+'"/>'+title+'</g>'
  })
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+d.width+'" height="'+d.height+
    '" font-family="Microsoft YaHei,Arial,sans-serif" font-size="16" text-anchor="middle">'+
    '<path d="'+d.edges.join(' ')+'" fill="none" stroke="#6990bf" stroke-width="2"/>'+nodes.join('')+'</svg>'
}
