import {answerOnly,operationText,selectionAction} from './word-draft.ts'
import type {Selection} from '@tiptap/pm/state'
import type {Node} from '@tiptap/pm/model'

export type ReadScope='nearby'|'selected'|'document'

// Fail closed for ambiguous selection prompts. A question should never grant
// a write tool merely because the user highlighted a sentence.
const change=/润色|改写|修改|重写|替换|改成|改为|改得|换成|换个说法|更改|缩写|(?:再|更|变)(?:短|简洁|精炼)(?:一?些|一点)|精简|缩短|压缩|删减|删除|优化|修订|修正|纠正|更正|统一|调整|翻译|译成|译为|补充|补全|完善|重排|整理|改(?:一下|下|到|进)|概括(?:为|成)|合(?:并|成)(?:为|成)?(?:一|1)段|[仅只]改|replace_selection|replace_blocks/
function requestsStructure(task:string){
  const action=task.replace(/(?:不要|别|不必|不用|无需|不|勿)(?:再|重新)?(?:拆|分|加|列成|添加)/g,'')
  return /拆(?:分|成|开)|分(?:为|成|段|点|条|项|层)|(?:添加|加上|加|重新)(?:序号|编号)|列成(?:清单|列表)/.test(action)
}
const whole=/全文|全篇|整篇|整份|整个文档|所有段落/
const reference=/(?:参考|结合|通读|参照|根据|对照|联系|依据|阅读|阅读完|读完|读)(?:一下)?(?:全文|全篇|整篇|整份|整个文档)/g
export function expandsSelection(input:string){
  return /扩写|展开|扩充|补充细节|丰富内容/.test(operationText(input))
}
export function selectionIntent(input:string){
  const text=selectionAction(operationText(input)).trim()
  // A labelled brief describes content, never the authority to edit. Keep
  // prohibitions and whole-document requests in scope for the entire input.
  const task=text.split(/(?:^|[。；;\n]|(?<=[?？]))\s*(?:写作说明|写作要求|写作规则)\s*[:：]/,1)[0]
  const replace=/(?:把|将)?(?:选中文字|选中的文字|选区)(?:直接)?替换(?:成|为)/.test(task)
  // A quoted wording ban limits the replacement. Keep the quote itself and
  // any surrounding edit prohibitions visible to the safety checks.
  const authority=replace?task+text.slice(task.length).replace(/(?:不能|不要|不可|不允许|别|禁止)写成(?=\s*(?:“[^”\n]+”|"[^"\n]+"))/g,''):text
  if(answerOnly(authority)||answerOnly(task)||/只(?:给|看|说|提|输出)/.test(authority))return 'answer'
  // A question may precede a distinct command. Only its trailing clause
  // can grant write access. Prohibitions above still apply to both clauses.
  const intent=task.split(/[?？]/).at(-1)!.trim()
  if(/解释|什么意思|如何|怎么|为何|为什么|是否|能否|可否|建议|有什么问题|分析一下|检查一下/.test(intent))return 'answer'
  if(!change.test(intent)&&!requestsStructure(intent)&&!expandsSelection(intent)&&!/^(?:Translate|Polish) the selected\b/i.test(intent))return 'answer'
  if(whole.test(text.replace(reference,'')))return 'document'
  return 'edit'
}

type PendingEdit={doc:Node;selection:Selection;binding:unknown;task:string;read:ReadScope}
export function resumeEdit(input:string,last:PendingEdit|null,doc:Node,selection:Selection,binding:unknown){
  if(!/^(?:请)?(?:继续|直接改到选区|直接写入选区)[。！!]*$/.test(input.trim()))return
  return last?.task&&last.binding===binding&&last.doc===doc&&last.selection.eq(selection)?last:null
}

export function selectionReadScope(input:string,choice:ReadScope):ReadScope{
  if(choice==='selected'||/(?:仅|只)(?:读|看|阅读|参考|使用)(?:我|当前)?(?:所选|选中|选区)/.test(input))return 'selected'
  if(/(?:不要|不能|无需|勿|别|不必|不)(?:再|去)?(?:看|读|阅读|参考|结合|使用|通读)全文/.test(input))return 'nearby'
  const direct=input.trim().replace(/^(?:请帮我|请|帮我|麻烦)(?:先)?/,'')
  return choice==='document'||direct.search(reference)===0?'document':'nearby'
}

// Route mixed selections through the diff writer so unchanged characters keep
// their original run instead of inheriting the first character's styling.
export function mixedFonts(runs:readonly Node[]){
  const styles=new Set<string>()
  for(const node of runs){
    if(!node.isText)continue
    styles.add(JSON.stringify(node.marks.map(mark=>[mark.type.name,mark.attrs])))
  }
  return styles.size>1
}

export function editReceipt(changed:boolean,reason?:string,tracked=false){
  if(changed)return tracked?'已修改选区，未保存。已生成修订，请在审阅中确认。':'已修改选区，未保存。请核对正文。'
  return '选区未修改。'+(reason||'没有可应用的修改，请核对选区和要求。')
}

// The native descriptions point to <sel> tags. This adapter supplies JSON
// ranges, so describe exactly those fields while keeping the native schema.
export function selectionTools<T extends {name:string;description:string}>(tools:T[],scope:{inline:boolean;whole:boolean}){
  const name=scope.inline?'replace_selection':'replace_blocks'
  if(!scope.inline&&!scope.whole)return []
  const description=scope.inline
    ?'替换 selected 的全部文字。参数对象只有 html 字符串，填写替换后的行内文字。before、after 和 document 仅供参考。'
    :'替换 selected 对应的完整段落。参数对象包含整数 startBlockIndex、endBlockIndex 和字符串 html，段落范围取自 startIndex、endIndex。'
  return tools.filter(t=>t.name===name).map(t=>({...t,description}))
}

type SelectedRange={from:number;to:number;startIndex:number;endIndex:number}
type Redact=(json:ReturnType<Node['toJSON']>,from:number,to:number)=>string
export function selectionContext(doc:Node,range:SelectedRange,read:ReadScope,redact:Redact){
  const {from,to,startIndex,endIndex}=range
  const json=doc.toJSON()
  const slice=(a:number,b:number)=>redact(json,a,b)
  const selected=slice(from,to)
  const base={startIndex,endIndex,selected}
  if(read==='selected')return base
  if(read==='document'){
    const document=slice(0,doc.content.size)
    if(document.length>64000)throw Error('正文过长，请改用「参考上下文」。')
    return {...base,document}
  }
  const left=doc.resolve(from).depth?doc.resolve(from).before(1):from
  const right=doc.resolve(to).depth?doc.resolve(to).after(1):to
  const before=Math.max(0,left-(doc.childBefore(left).node?.nodeSize??0))
  const after=Math.min(doc.content.size,right+(doc.childAfter(right).node?.nodeSize??0))
  return {...base,before:slice(Math.max(before,from-1000),from),after:slice(to,Math.min(after,to+1000))}
}
