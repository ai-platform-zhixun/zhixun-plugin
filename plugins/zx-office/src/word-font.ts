import type {Node} from '@tiptap/pm/model'
import type {Selection} from '@tiptap/pm/state'
import {isOfficeCjkFont} from './office-fonts.ts'

const common=['仿宋','仿宋_GB2312','楷体_GB2312','宋体','黑体','楷体','微软雅黑','方正小标宋简体','Times New Roman']
const command=/^(?:请帮我|请|帮我|麻烦)?(?:把|将)?(?:(?:当前)?(?:选中(?:的)?(?:文字|文本|内容|部分)|所选(?:文字|文本|内容)|选区)(?:的)?)?(?:(?:统一|调整|修改|设置|更改|改|换|设)?(?:中文)?字体(?:统一|调整|修改|设置|更改|改|换|设)?(?:成|为|至|用|[:：])|(?:统一|调整|修改|设置|更改|改|换|设)(?:成|为|至)|使用|改用|换用)\s*(?:“([^”]+)”|"([^"]+)"|「([^」]+)」|([^，,。；;！？?!\n]+?))(?:字体)?[。！!]*$/u

/** undefined keeps ordinary conversation, false blocks an unknown font directive. */
export function fontCommand(input:string,candidates:readonly string[]=[]):string|false|undefined{
  const text=input.trim()
  const match=command.exec(text)
  if(!match)return
  const name=(match[1]??match[2]??match[3]??match[4]).trim()
  const known=[...common,...candidates].find(f=>f.toLowerCase()===name.toLowerCase())
  if(known)return known
  if(isOfficeCjkFont(name))return name
  if(text.includes('字体')&&!/[吗呢么]$/.test(text))return false
}

export function inspectFont(doc:Node,selection:Selection,font:string,eastAsian:boolean,allowed:ReadonlySet<string>){
  const {from,to,$from,$to}=selection
  let safe=!selection.empty&&$from.depth===1&&$to.depth===1&&selection.ranges.length===1
  let present=false,matched=true,tracked=true
  doc.nodesBetween(from,to,node=>{
    if(!node.isText){
      if(!['docParagraph','docHeading'].includes(node.type.name)||node.attrs.blockRevision||node.attrs.pPrChange){
        safe=false
        return false
      }
      return
    }
    present=true
    if(node.marks.some(m=>!allowed.has(m.type.name)))safe=false
    const attrs=node.marks.find(m=>m.type.name==='docTextStyle')?.attrs
    if(attrs?.fontAscii!==font||eastAsian&&(attrs?.font!==font||attrs.eastAsiaFont!==font||attrs.eaSlotEmpty))matched=false
    if(!node.marks.some(m=>m.type.name==='rprChange'&&m.attrs.author==='智询'))tracked=false
  })
  return {safe:safe&&present,matched:matched&&present,tracked:tracked&&present}
}
