type Container = {array:boolean; field:string; index:number; readingKey:boolean}

// Only these paths are audience-facing. Ignore styling, image queries, skill
// selections and other metadata, even when a response is only partly received.
function prefix(stack:Container[],pages:number[]):string|undefined{
  if(stack.some(part=>!part.array&&/[\/\[\]]/.test(part.field)))return
  const path=stack.map(part=>part.array?'[]':part.field).join('/')
  // Only a slide title gets a Markdown heading. Numbered points in the
  // user-facing body must stay numbered points.
  const number=(index:number)=>'\n### 第 '+(pages[index]??index+1)+' 页　'
  switch(path){
    case 'titles/[]':return number(stack[1].index)
    case 'pages/[]/title':return number(stack[1].index)
    case 'pages/[]/content':
    case 'pages/[]/brief':
    case 'lead':
    case 'check':
    case 'action':return '\n'
    case 'pages/[]/text/[]':return pages.length!==1&&stack[3].index===0?number(stack[1].index):'\n'
    case 'elements/[]/paragraphs/[]/runs/[]/text':return stack[5].index===0?'\n':''
    default:return stack.length===2&&stack[0].field==='insights'&&!stack[1].array?'\n':undefined
  }
}

/** Incremental, display-only projection. The editor still validates the original
 * response before writing anything. Never display a raw or malformed fallback. */
export class SlideDraft {
  text=''
  private stack:Container[]=[]
  private string=false
  private escape=''
  private key=''
  private visible=false
  private finished=false
  private readonly pages:number[]
  constructor(label:string){
    this.pages=label.match(/^第 ([\d、]+) 页/)?.[1].split('、').map(Number)??[]
  }

  append(delta:string){
    for(const char of delta){
      if(this.finished)return
      const top=this.stack.at(-1)
      if(this.string){
        let value=char
        if(this.escape){
          this.escape+=char
          if(this.escape[1]==='u'&&this.escape.length<6)continue
          try{value=JSON.parse('"'+this.escape+'"')}catch{this.finished=true;return}
          this.escape=''
        }else if(char==='\\'){this.escape=char;continue}
        else if(char==='"'){
          if(top?.readingKey)top.field=this.key
          this.string=false
          continue
        }
        if(top?.readingKey)this.key+=value
        else if(this.visible)this.text+=value
        continue
      }
      if(!top&&char!=='{')continue
      if(char==='{'||char==='['){
        if(this.stack.length>=32){this.finished=true;return}
        this.stack.push({array:char==='[',field:'',index:0,readingKey:char==='{'})
      }else if(top){
        if(char==='}'||char===']'){
          this.stack.pop()
          this.finished=!this.stack.length||top.array!==(char===']')
        }else if(char===','){
          top.index++
          top.readingKey=!top.array
          top.field=''
        }else if(char===':')top.readingKey=false
        else if(char==='"'){
          this.string=true
          this.key=''
          const label=top.readingKey?undefined:prefix(this.stack,this.pages)
          this.visible=label!==undefined
          if(label!==undefined)this.text+=this.text?label:label.trimStart()
        }
      }
    }
  }
}
