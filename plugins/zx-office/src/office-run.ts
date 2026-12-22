import {sheetAuthority,type SheetAuthority} from './sheet-authority.ts'
import type {Editor} from './office-skills.ts'
import {permitsTool} from './office-policy.ts'

type Tool={name:string}
type Cell={address:string;value:unknown}
type Execution={isError?:boolean;mutated?:boolean;summary?:string;zxReadback?:()=>Cell[];zxSourceReceipt?:string}

// Use only authorized numeric cells in the final change notice. Never infer
// related totals or render cell contents as Markdown.
function sheetResult(read:()=>Cell[],partial:boolean){
  const summary=partial?'部分操作未成功，请核对已应用的修改。':'修改已应用到工作簿。'
  try{
    const values=read().slice(0,8).filter(c=>/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(c.address)&&Number.isFinite(c.value))
    if(values.length)return summary+'末批写入区域回读值为 '+values.map(c=>c.address+' = '+c.value).join('，')+'。其他计算结果请在表格中核对。'
  }catch{
    // The editor may have been closed or invalidated since dispatch.
  }
  return summary+'请在表格中核对实际数值和公式结果。'
}
type Dependencies={
  kind:Editor
  valid:(signal?:AbortSignal)=>Promise<boolean>
  template?:string
  rules:string
  release?:()=>void
}
const readTools:Record<Editor,Set<string>>={
  docs:new Set(['get_document_context','read_blocks','read_comments','read_notes','read_revisions','list_styles']),
  sheets:new Set(['get_workbook_context','read_cells','read_formats','read_range','read_sheet_features','find_cells','aggregate_range','trace_precedents','trace_dependents','load_guide','compare_attached_workbooks']),
  slides:new Set(['read_slide','list_style_templates'])
}

export function readOnlyRequest(text:string){
  return /(?:^|[，,。；;！!\s])(?:请)?(?:只读|仅供审阅|只(?:需|要)?(?:回复|回答|给出建议|列出问题|检查|分析|核对|审阅)|仅(?:回复|回答|检查|核对|审阅))|(?:不要|禁止|不得|不允许|无需|别)(?:直接|实际)?(?:修改|改动|改写|写入|编辑|更改|操作)(?:正文|原文|文档|文件|表格|工作簿|幻灯片|演示文稿|内容|数据|[，。！；,;!\s]|$)/.test(text)
}

const wrote=/(?:已(?:经)?|成功)(?:为你|为您|帮你|帮您|完成|全部|成功|直接|将.{1,22}?)?(?:合并|导入|写入|修改|更改|更新|插入|填入|填写|替换|删除|添加|应用|改为|调整|新增|创建了工作表)|(?:文档|正文|表格|单元格|幻灯片|工作簿)已完成|(?:have |successfully )(?:updated|edited|inserted|modified|deleted|applied)\b/i
const saved=/(?:已(?:经)?|成功)(?:为你|为您|完成|成功)?(?:保存|另存|写入磁盘)|(?:文件|文档|工作簿|演示文稿)保存成功|(?:have |successfully )saved\b/i

// GenOffice allows one corrective turn. Never retry an attempted edit here.
export function missingInsert(text:string,executed:readonly unknown[],direct=false){
  return !executed.length&&(direct||wrote.test(text)||saved.test(text))
    ?'尚未执行写入。若材料足够，请调用 insert_content 提交本轮要求的一段纯文字。否则说明缺少什么，不得声称已写入或保存。'
    :null
}

// One user submission can span several model turns. The model sees only a
// snapshot of the current tools. Execution intersects it with the live set.
export class OfficeRun{
  readonly id=crypto.randomUUID()
  readonly readOnly:boolean
  private readonly sheet?:SheetAuthority
  private deps:Dependencies
  private issued=new Set<string>()
  private closed=false
  private blocked=false
  private changes=0
  private sheetRead?:()=>Cell[]
  private errors=0
  private reportReceipt?:string
  private sourceReceipt?:string
  private calls=0
  private seen=new Set<string>()
  constructor(deps:Dependencies,instruction:string){
    this.deps=deps
    if(deps.kind==='sheets')this.sheet=sheetAuthority(instruction)
    this.readOnly=this.sheet?this.sheet.kind==='read':readOnlyRequest(instruction)
  }
  get system(){
    if(this.closed||this.blocked)return ''
    if(this.sheet?.kind==='newSheets')return this.deps.rules+
      '\n只在新建的工作表写入。先读取源表数据，再单独执行 add_sheet，随后用 get_workbook_context 查询新表 ID，使用该 ID 分批写入数据和公式。建表并不代表已写入内容，不得重复建表。'
    return (this.readOnly?'\n本轮只读，仅说明发现或建议，不修改文件。':'')+this.deps.rules
  }
  private allowed(name:string){
    if(!permitsTool(this.deps.kind,this.deps.template,name))return false
    if(name==='summarize_tasks'||this.sheet?.kind==='tasks')return name==='summarize_tasks'&&this.sheet?.kind==='tasks'
    if(name==='audit_staff_records'||this.sheet?.kind==='report'&&this.sheet.report==='staff')
      return name==='audit_staff_records'&&!!this.sheet&&(this.readOnly||this.sheet.kind==='report'&&this.sheet.report==='staff')
    if(this.sheet?.kind==='report')return name==='load_office_skill'||name===(this.sheet.report==='reconcile'?'reconcile_receivables':'compare_attached_workbooks')
    if(this.sheet&&name==='reconcile_receivables')return this.readOnly
    if(name==='load_office_skill'||name==='read_attachment'||readTools[this.deps.kind].has(name))return true
    if(this.readOnly)return false
    if(this.sheet&&name==='merge_attached_workbooks')return this.sheet.kind==='merge'
    if(this.sheet?.kind==='merge')return false
    return !this.sheet||this.sheet.kind==='edit'||name==='propose_operations'
  }
  offer<T extends Tool>(tools:readonly T[]){
    const next=this.closed||this.blocked?[]:tools.filter(t=>this.allowed(t.name))
    this.issued=new Set(next.map(t=>t.name))
    return next
  }
  async execute<T extends Execution>(call:{id:string;name:string},live:()=>readonly Tool[],signal:AbortSignal|undefined,invoke:()=>T|Promise<T>){
    const denied={isError:true,mutated:false,summary:'操作未执行',output:'该工具不在本轮可用范围内，或权限、选区已变化。请停止该操作。'}
    const offered=this.issued
    const allowed=()=>!this.closed&&!this.blocked&&!signal?.aborted&&this.issued===offered&&offered.has(call.name)&&
      this.allowed(call.name)&&live().some(t=>t.name===call.name)
    if(!call.id||this.seen.has(call.id)||!allowed())return denied
    this.seen.add(call.id)
    if(!await this.deps.valid(signal)&&!signal?.aborted){
      this.blocked=true
      this.deps.release?.()
    }
    if(!allowed())return denied
    return invoke()
  }
  get hasSourceReceipt(){return !!this.sourceReceipt}
  record(result:Execution){
    if(this.closed)return
    this.calls++
    this.reportReceipt=undefined
    if(result.isError)this.errors++
    if(this.sheet&&result.zxSourceReceipt&&(!this.changes||result.mutated))this.sourceReceipt=result.zxSourceReceipt
    if(result.mutated===true&&(!result.isError||result.zxSourceReceipt)){
      if(!result.zxSourceReceipt)this.sourceReceipt=undefined
      this.changes++
      if(this.deps.template==='open-source-review'&&/^已更新 [1-9]\d* 处，尚未保存。$/.test(result.summary??''))
        this.reportReceipt=result.summary
      if(this.deps.kind==='sheets')this.sheetRead=result.zxReadback
    }
  }
  finish(text:string,status:'done'|'cancelled'|'failed'|'limited',paragraph=false){
    if(this.closed)return text
    const read=this.sheetRead
    this.sheetRead=undefined
    this.closed=true
    this.issued.clear()
    this.deps.release?.()
    this.deps.rules=''
    const receipt={id:this.id,editor:this.deps.kind,readOnly:this.readOnly,calls:this.calls,
      changes:this.changes,errors:this.errors,status:this.blocked?'revoked':status}
    if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('zx-office-receipt',{detail:receipt}))
    if(this.sourceReceipt)return this.sourceReceipt
    if(status==='cancelled'||status==='failed')return text
    if(this.blocked)return this.changes?'权限或模板已变化，后续操作已停止。请核对已有修改。':'权限或模板已变化，本轮未写入，请重新发送。'
    if(paragraph&&this.deps.kind==='docs'&&this.changes===1&&status==='done')return '正文已写入，请核对后保存。'
    if(read)return sheetResult(read,this.errors>0||status==='limited')
    if(!this.changes&&(wrote.test(text)||saved.test(text)))return '本轮没有收到编辑器的修改回执，请核对当前内容。'
    if(this.changes&&saved.test(text))return '编辑器已应用修改。请通过文件菜单确认保存状态。'
    if(this.errors&&this.reportReceipt&&status==='done')
      return '前次操作未成功。本次'+this.reportReceipt+'请核对实际改动和待核事项。'
    if(this.errors&&wrote.test(text))return '部分操作未成功，请核对编辑器中的实际修改。'
    return text
  }
}
