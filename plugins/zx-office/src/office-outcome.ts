import type {WordAction} from './office-intent.ts'

export type Result={zxThreads?:{id:string;block?:number;question:boolean}[];isError?:boolean;mutated?:boolean;output?:string}
const labels:Record<string,string>={read_revisions:'修订明细',read_comments:'批注',read_notes:'脚注和尾注'}
// Only an assertion by the assistant needs a receipt. Leave quotes, historical
// descriptions, field values and third-party changes in the answer.
const claim=/(?:^|[。！!\n])\s*(?:[-*#]\s*)*(?:我|本次|本轮|助手)?(?:已(?:经)?|成功)(?:为您|为你|帮你|帮您|直接|全部|完成|成功)?(?:将.{1,32}?(?:改为|替换|修改)|写入|修改|更改|更新|插入|替换|删除|添加|应用|调整|新增|合并|导入|创建|填入|填写|改为|重新排版|排版|接受|拒绝|采纳|解决|回复|标记|处理|保存|另存)|(?:^|\n)\s*(?:I(?:'ve| have)|We have)\s+(?:successfully )?(?:updated|edited|modified|saved|inserted|deleted|accepted|rejected|resolved|applied)\b/i
const actionClaims:[RegExp,string][]=[
  [/已(?:经)?(?:全部|成功)?(?:接受|采纳).{0,12}(?:修订|更改)|I have accepted/i,'accept_changes'],
  [/已(?:经)?(?:全部|成功)?拒绝.{0,12}(?:修订|更改)|I have rejected/i,'reject_changes'],
  [/已(?:经)?(?:全部|成功)?(?:解决|标记为已解决).{0,12}批注|I have resolved/i,'resolve_comment'],
  [/已(?:经)?回复.{0,12}批注/,'reply_comment'],
]
const absent='未能确认本次修改，请核对文档后重试。'
export class OfficeOutcome{
  private confirmed=new Set<string>()
  private failures=new Set<string>()
  private pending?:number
  private partial?:number
  private comments=new Map<string,number>()
  private replied=new Set<string>()
  private modified=new Set<number>()

  record(name:string,r:Result,input:Record<string,unknown>={}){
    if(!name)return
    if(r.isError){this.failures.add(name);return}
    this.failures.delete(name)
    const output=r.output??''
    if(r.mutated||name.startsWith('read_')||name==='select_range'||name==='resolve_comment')this.confirmed.add(name)
    if(name==='read_revisions'){
      const count=output.match(/^Tracked revisions \((\d+) pending;/)
      this.pending=output==='(the document has no tracked revisions)'?0:count?Number(count[1]):undefined
      this.partial=Number(output.match(/…and (\d+) more revision\(s\) not listed\.$/)?.[1]??0)
    }
    if(name==='read_comments'){
      this.comments.clear()
      for(const thread of r.zxThreads??[]){
        if(typeof thread.block==='number')this.comments.set(thread.id,thread.question?-1:thread.block)
      }
    }
    if(name==='reply_comment'&&r.mutated&&typeof input.parentId==='string')this.replied.add(input.parentId)
    if(name==='replace_blocks'&&r.mutated&&typeof input.startBlockIndex==='number')this.modified.add(input.startBlockIndex)
  }
  commentAllowed(name:string,args:Record<string,unknown>){
    if(name==='reply_comment')return typeof args.parentId==='string'&&this.comments.has(args.parentId)
    if(name==='resolve_comment'){
      const block=this.comments.get(String(args.id))
      return block!==undefined&&this.replied.has(String(args.id))&&this.modified.has(block)
    }
    if(name==='replace_blocks')return typeof args.startBlockIndex==='number'&&args.startBlockIndex>=0&&
      args.startBlockIndex===args.endBlockIndex&&[...this.comments.values()].includes(args.startBlockIndex)
    return true
  }
  report(text:string,action:WordAction,changes:number,required:Set<string>,limited:boolean){
    const answer=text.replace(/“[^”]*”|「[^」]*」|"[^"]*"/g,'')
    if(!this.confirmed.has('select_range')&&/^(?:我)?已(?:为您|为你)?(?:定位到|选中(?:了)?\s*\$?[A-Z]+\$?\d+)|^I (?:have )?(?:selected|located)\b/i.test(answer))
      return '未能确认已定位到目标区域，请核对工作表和地址。'
    const reading=['read','summary','mindmap','revisions'].includes(action)
    const assertion=claim.test(answer)&&(!reading||
      /^(?:我|本轮|本次|助手|I |We )|(?:为您|为你|帮你|帮您)|^已(?:经)?(?:将|全部|成功|直接)?(?:修改|编辑|保存|解决|接受|拒绝|重新排版|应用|合并|导入|完成|删除|写入|替换)(?:[。!，,]|$|文件|文档|工作簿|原文|正文|幻灯片|所有|全部|第|并)|已.*(?:修改|另存|保存)文档/.test(answer))
    if(reading&&!changes&&assertion)return '本次仅查看，未修改或保存文件。请重新提出需要执行的操作。'
    if(assertion&&actionClaims.some(([pattern,tool])=>pattern.test(answer)&&!this.confirmed.has(tool)))return absent
    if(!changes&&assertion&&!this.confirmed.has('resolve_comment'))return absent
    if(!changes){
      for(const reader of required){
        if(!this.confirmed.has(reader))return '未能读取'+labels[reader]+'，无法确认结果。请核对查看范围后重试。'
      }
      if(required.has('read_revisions')){
        if(this.pending===0)return '当前文档没有待处理的修订。'
        if(this.partial&&this.pending)return '文档共有 '+this.pending+' 条待处理修订，本次仅列出前 '+(this.pending-this.partial)+' 条，以下分析未覆盖其余修订。\n'+text
        if(action==='revisions'&&this.pending===undefined)return '未能确认修订数量，请重新读取修订明细。'
      }
      if(!text.trim()&&this.failures.size)return '本次操作未完成，请核对可用范围后重试。'
      if(limited&&required.size)return '本次分析未完成，请勿作为完整结果使用。\n'+text
    }
    return undefined
  }
}
