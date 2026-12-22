// Only generated paragraphs enter this adapter. Word lists, tables, headings,
// rich objects and the employee's existing document keep their native structure.
type Run={type:string;text?:string;marks?:unknown[]}
type Block={type:string;content?:Run[];attrs?:Record<string,unknown>}
const ordinal='一二三四五六七八九十'
const marker=/(?:^|[。！？；;：:!?]|\s)\s*(?:([一二三四五六七八九十]|\d{1,2})(、|[.．](?!\d)|[)）])|[（(]([一二三四五六七八九十]|\d{1,2})[)）]|([•●▪]|[-*](?=\s)))\s*/g

function boundaries(text:string){
  const starts:number[]=[]
  let previous=0,style='',body=0
  for(const m of text.matchAll(marker)){
    const prefix=m[0].match(/^[。！？；;：:!?\s]*/u)![0]
    const start=m.index+prefix.length
    const label=m[1]??m[3]??''
    const chinese=ordinal.indexOf(label)
    const value=m[4]?previous+1:chinese>=0?chinese+1:Number(label)
    const kind=m[4]??(m[2]??'()')+(chinese>=0?'zh':'digit')
    if(!starts.length){
      if(value!==1||start&&!/[：:\n]\s*$/.test(text.slice(0,start)))return []
    }else if(kind!==style||value!==previous+1||!text.slice(body,start).trim())return []
    starts.push(start)
    previous=value
    style=kind
    body=m.index+m[0].length
  }
  return starts.length>=2&&text.slice(body).trim()?starts:[]
}

export function splitItems<T extends Block>(nodes:T[]):T[]{
  return nodes.flatMap(node=>{
    const runs=node.content
    // The native importer represents pre and blockquote as decorated paragraphs.
    if(node.type!=='docParagraph'||node.attrs?.borders||node.attrs?.shadingFill||!runs?.length||runs.some(r=>r.type!=='text'&&r.type!=='hardBreak'))return [node]
    const text=runs.map(r=>r.text??'\n').join('')
    const cuts=boundaries(text)
    if(!cuts.length)return [node]
    if(cuts[0])cuts.unshift(0)
    let index=0,pos=0
    return cuts.map((start,i)=>{
      const end=text.slice(start,cuts[i+1]).trimEnd().length+start
      const content:Run[]=[]
      while(index<runs.length&&pos<end){
        const run=runs[index]
        const next=pos+(run.text?.length??1)
        if(next>start)content.push(run.text===undefined?run:
          {...run,text:run.text.slice(Math.max(0,start-pos),end-pos)})
        if(next>end)break
        pos=next
        index++
      }
      return {...node,content}
    })
  })
}

// Flatten only top-level layout wrappers. Keep inline runs on either side of
// a child block together, and leave table cells and list nesting to the parser.
export function unwrapBlocks(body:HTMLElement){
  const container='div,section,article,main'
  const block=container+',p,h1,h2,h3,h4,h5,h6,ol,ul,table,pre,blockquote,formula'
  const visit=(parent:Element)=>{
    for(const el of Array.from(parent.children)){
      if(!el.matches(container)||!Array.from(el.children).some(child=>child.matches(block)))continue
      visit(el)
      let run:HTMLElement|undefined
      for(const child of Array.from(el.childNodes)){
        if(child instanceof Element&&child.matches(block)){
          run=undefined
          el.before(child)
        }else{
          if(!run){
            if(child.nodeType===Node.TEXT_NODE&&!child.textContent?.trim())continue
            run=body.ownerDocument.createElement('p')
            el.before(run)
          }
          run.append(child)
        }
      }
      el.remove()
    }
  }
  visit(body)
}

export const blockRule='每个标题、正文自然段和分项各自独立。标题用 h1 至 h6，正文用 p，显式编号每项单独一个 p，自动列表每项一个 li。不可用空格或 br 代替分段，不重复编号。合成一段时仅用一个 p，改成连贯正文。'
