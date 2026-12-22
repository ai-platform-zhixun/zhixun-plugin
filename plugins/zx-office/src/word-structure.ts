// Only generated paragraphs enter this adapter. Word lists, tables, headings,
// rich objects and the employee's existing document keep their native structure.
import type {Node as DocNode} from '@tiptap/pm/model'
import {selectionIntent} from './word-selection.ts'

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

// A continuation may only address one item in the immediately preceding
// generated range. Do not interpret an arbitrary document-wide ordinal.
const itemRef=/第\s*([一二三四五六七八九十]|\d{1,2})\s*[项条点段]/g
export function itemIndex(task:string,rows:string[]){
  const refs=Array.from(task.matchAll(itemRef))
  if(refs.length!==1||rows.length<2||selectionIntent(task)!=='edit')return -1
  const label=refs[0][1]
  const index=/^\d/.test(label)?Number(label)-1:ordinal.indexOf(label)
  if(index<0||index>=rows.length)return -1
  return boundaries(rows.join('\n')).length===rows.length&&rows.every(row=>/^[（(]?[一二三四五六七八九十\d]+[）)、.．]/.test(row))?index:-1
}

type Items={doc:DocNode;start:number;end:number}
export function followItem(input:string,items:Items){
  const {doc,start,end}=items
  const nodes=doc.content.content.slice(start,end+1)
  if(nodes.some(n=>n.type.name!=='docParagraph'||n.attrs.blockRevision||n.content.content.some(r=>!r.isText||r.marks.some(m=>['ins','del'].includes(m.type.name)))))return
  const index=itemIndex(input,nodes.map(n=>n.textContent))
  if(index<0)return
  const node=nodes[index]
  const at=doc.content.content.slice(0,start+index).reduce((p,n)=>p+n.nodeSize,0)
  // The marker stays in the document even if the writer returns only the body.
  const prefix=node.textContent.match(/^[（(]?[一二三四五六七八九十\d]+[）)、.．]\s*/)?.[0]
  if(!prefix||node.textContent.length===prefix.length)return
  return {from:at+1+prefix.length,to:at+node.nodeSize-1,prefix:prefix.trim()}
}

// Excluding an unchanged paragraph from the replacement preserves its Word
// bookmarks, character formatting and paragraph anchors even on a split.
export function sameParagraph(old:DocNode,next:Block){
  if(old.type.name!=='docParagraph'||next.type!=='docParagraph'||!old.textContent||old.attrs.blockRevision)return false
  if(next.attrs&&Object.entries(next.attrs).some(([k,v])=>k!=='aiChanged'&&v!=null&&v!==false))return false
  return !!next.content?.every(r=>r.type==='text'&&!r.marks?.length)&&
    old.textContent===next.content.map(r=>r.text).join('')
}

export const blockRule='每个标题、正文自然段和分项各自独立。标题用 h1 至 h6，正文用 p，显式编号每项单独一个 p，自动列表每项一个 li。不可用空格或 br 代替分段，不重复编号。合成一段时仅用一个 p，改成连贯正文。'
