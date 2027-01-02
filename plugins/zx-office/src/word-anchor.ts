type Run={text:string,image?:unknown}
type Anchor<T extends Run=Run>={source:string[],parts:string[],runs:T[]}
type Slot={start:number,end:number,open:string,value:string}

// Keep the original OOXML, including compatibility fallbacks and relationship
// IDs. Only direct p/r/t character data belongs to this editing surface.
function slots(xml:string):Slot[]|null {
  if(!xml.startsWith('<w:p')||!xml.includes('<wp:anchor')||xml.includes('<!')||xml.includes('<?'))return null
  const result:Slot[]=[]
  const stack:string[]=[]
  let start=0,open='',root=false
  for(const m of xml.matchAll(/<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g)){
    const [tag,closing,name,attrs]=m
    const at=m.index!
    if(closing){
      if(stack.pop()!==name)return null
      if(stack.length===2&&name==='w:t'){
        const raw=xml.slice(start+open.length,at)
        if(/<|&(?!(?:amp|lt|gt|apos|quot);)/.test(raw))return null
        const value=raw.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&')
        result.push({start,end:at+tag.length,open,value})
      }
      continue
    }
    if(!stack.length){
      if(root||name!=='w:p')return null
      root=true
    }else if(stack.length===1){
      if(!['w:r','w:pPr'].includes(name))return null
    }else if(stack.length===2&&stack[1]==='w:r'){
      if(!['w:rPr','w:t','w:drawing','w:pict','mc:AlternateContent'].includes(name))return null
      if(name==='w:t'){start=at;open=tag}
    }else if(stack[2]==='w:t'||name==='wp:inline'||name==='w:rPrChange'||name==='w:pPrChange')return null
    if(!attrs.endsWith('/'))stack.push(name)
  }
  return root&&!stack.length&&result.length?result:null
}

export function anchorModel<T extends Run>(xml?:string,runs?:T[]):Anchor<T>|null {
  if(!xml||!runs?.length||runs.some(r=>r.image||/[\r\n\t]/.test(r.text)))return null
  const parts=slots(xml)?.map(s=>s.value)
  if(!parts||parts.join('')!==runs.map(r=>r.text).join(''))return null
  return {source:parts,parts,runs}
}

// Retain both the renderer's run boundaries and the source XML boundaries.
// A replacement inherits the first affected run, untouched suffixes keep theirs.
export function editAnchor<T extends Run>(model:Anchor<T>,text:string):Anchor<T>{
  const old=model.parts.join('')
  if(old===text)return model
  const a=Array.from(old),b=Array.from(text)
  let i=0,j=0
  while(i<a.length&&i<b.length&&a[i]===b[i])i++
  while(j<a.length-i&&j<b.length-i&&a[a.length-1-j]===b[b.length-1-j])j++
  const from=a.slice(0,i).join('').length,to=old.length-a.slice(a.length-j).join('').length
  const insertion=b.slice(i,b.length-j).join('')
  function replace(parts:string[]){
    let offset=0,placed=false
    return parts.map((s,index)=>{
      const start=offset
      offset+=s.length
      if(!placed&&(offset>from||index===parts.length-1)){
        placed=true
        return s.slice(0,from-start)+insertion+s.slice(Math.max(0,to-start))
      }
      return placed?s.slice(Math.max(0,to-start)):s
    })
  }
  const edited=replace(model.runs.map(r=>r.text))
  return {source:model.source,parts:replace(model.parts),runs:model.runs.map((r,n)=>({...r,text:edited[n]}))}
}

export function applyAnchor(xml:string,model:Anchor):string{
  const found=slots(xml)
  if(!found||found.length!==model.parts.length||model.runs.map(r=>r.text).join('')!==model.parts.join(''))
    throw Error('锚定段落结构已变化，无法安全保存。')
  let result='',cursor=0
  for(const [i,slot] of found.entries()){
    const text=model.parts[i]
    if(slot.value===text)continue
    if(slot.value!==model.source[i]||/[\u0000-\u001f\ud800-\udfff\ufffe\uffff]/u.test(text))
      throw Error('锚定正文已变化或含无效字符，请核对后保存。')
    let tag=slot.open
    if(/^\s|\s$/.test(text))tag=tag.replace(/\s+xml:space=(?:"[^"]*"|'[^']*')/,'').slice(0,-1)+' xml:space="preserve">'
    const encoded=text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    result+=xml.slice(cursor,slot.start)+tag+encoded+'</w:t>'
    cursor=slot.end
  }
  return result+xml.slice(cursor)
}
export const hostedWord=typeof location!=='undefined'&&location.protocol==='https:'&&
  window.parent!==window&&!!document.querySelector('meta[name=zx-parent]')

// The drawing remains an atom. Only its body line participates in native
// text input and IME, with the parent editor owning save, undo and redo.
export function wireAnchor(
  dom:HTMLElement,read:()=>Anchor|null,allowed:()=>boolean,
  update:(next:Anchor)=>void,history:(redo:boolean)=>void,
){
  const line=dom.querySelector<HTMLElement>('.doc-textbox-stray')
  const initial=read()
  if(!line||!initial||line.textContent!==initial.parts.join(''))return null
  line.dataset.zxAnchor='true'
  line.style.cursor='text'
  line.style.userSelect='text'
  let composing=false
  const setEditable=(enabled:boolean)=>{
    line.contentEditable=enabled&&allowed()?'plaintext-only':'false'
  }
  const commit=()=>{
    const model=read()
    if(!model||composing||!allowed())return
    const text=line.textContent??''
    if(text!==model.parts.join(''))update(editAnchor(model,text))
  }
  const onStart=()=>{composing=true}
  const onEnd=()=>{composing=false;commit()}
  const onBefore=(event:InputEvent)=>{
    if(!allowed()||['insertParagraph','insertLineBreak','insertFromDrop','deleteByDrag'].includes(event.inputType))event.preventDefault()
  }
  const key=(event:KeyboardEvent)=>{
    if(event.isComposing||composing)return
    if(event.key==='Enter'){event.preventDefault();return}
    if(!(event.ctrlKey||event.metaKey)||event.altKey)return
    const k=event.key.toLowerCase()
    if(k==='z'||k==='y'){
      event.preventDefault()
      if(allowed())history(k==='y'||event.shiftKey)
    }
  }
  const paste=(event:ClipboardEvent)=>{
    event.preventDefault()
    const text=event.clipboardData?.getData('text/plain')
    const sel=window.getSelection()
    if(!text||!allowed()||!sel?.rangeCount)return
    const range=sel.getRangeAt(0)
    if(!line.contains(range.commonAncestorContainer))return
    const part=document.createTextNode(text.replace(/[\r\n\t]+/g,' '))
    range.deleteContents()
    range.insertNode(part)
    sel.collapse(part,part.length)
    commit()
  }
  line.addEventListener('compositionstart',onStart)
  line.addEventListener('compositionend',onEnd)
  line.addEventListener('input',commit)
  line.addEventListener('beforeinput',onBefore)
  line.addEventListener('keydown',key)
  line.addEventListener('paste',paste)
  window.addEventListener('ai-docs-commit-tables',commit)
  return {
    commit,setEditable,
    matches:(next:Anchor)=>line.textContent===next.parts.join(''),
    cleanup(){
      line.removeEventListener('compositionstart',onStart)
      line.removeEventListener('compositionend',onEnd)
      line.removeEventListener('input',commit)
      line.removeEventListener('beforeinput',onBefore)
      line.removeEventListener('keydown',key)
      line.removeEventListener('paste',paste)
      window.removeEventListener('ai-docs-commit-tables',commit)
    }
  }
}
