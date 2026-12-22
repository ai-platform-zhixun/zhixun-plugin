import {chooseSources} from './sheet-sources.ts'

type Sources=Parameters<typeof chooseSources>[0]
type Answer={message:string;importedSheets:number;partial?:boolean}
type Deps={
  getAttachments:()=>Sources
  run:(paths:string[],keys:string[]|null|'reconcile'|'tasks'|'staff',signal?:AbortSignal)=>Promise<Answer>
}
const indexes={type:'array',items:{type:'integer'},description:'按附件列表从 0 编号。省略时选择本轮全部表格。'}
export function createMergeSkill(deps:Deps){
  return {
    id:'workbook-merge',
    systemPrompt:'人力核查（花名册与部门报送、每日考勤与请假出差、应训清单与培训记录）直接用 audit_staff_records，一次处理本轮整批附件。生成部门任务进度汇总表（含可选制图）只调用 summarize_tasks，直接处理本批完整附件。应收台账与银行流水对账直接使用 reconcile_receivables，一次核对全部表格，不要用普通表格比对代替。其余多附件核对请直接用 compare_attached_workbooks，第一张为基准，后续报表合起来核对。只传用户指定的共同列名，口径不明先问清。明确要求合并或导入时用 merge_attached_workbooks。无需通过 read_attachment 读取整份表格或用单元格操作重建。只以实际工具回执为准。',
    tools:[
      {name:'audit_staff_records',description:'本地核查花名册与人员变动、考勤和请假出差、年度应训漏报。只读返回汇总。明确要求生成人力核查表才新增核查快照。无需参数。',
        inputSchema:{type:'object',properties:{},additionalProperties:false,required:[]}},
      {name:'summarize_tasks',description:'按部门汇总附件的任务状态，生成可追溯明细、公式汇总和员工要求的进度比较图，按工号逐人汇总时另列人员进度。整批处理，无需传参数。',
        inputSchema:{type:'object',properties:{},additionalProperties:false,required:[]}},
      {name:'reconcile_receivables',description:'按账单号、币种、期间核对应收台账和银行流水。只读给出净收、退款冲减和两侧余额。只有员工要求生成对账结果表时，本机才同时新增匹配明细、差异清单和双方核平表。',
        inputSchema:{type:'object',properties:{},additionalProperties:false,required:[]}},
      {name:'compare_attached_workbooks',description:'比对完整工作表，按共同列名组合匹配。相同表头允许列顺序不同。返回异常数量和行号。仅当员工明确要求生成差异清单时由本机新增一张表。',
        inputSchema:{type:'object',properties:{indexes,keys:{type:'array',items:{type:'string'},description:'作为匹配依据的列名，例如工号和日期。'}},required:['keys']}},
      {name:'merge_attached_workbooks',description:'将指定表格附件导入当前工作簿。员工明确按行合并时按表头追加为一张新表，其他情况按源工作表分别新增。由本机写入，无需另行操作。',
        inputSchema:{type:'object',properties:{indexes},required:[]}},
    ],
    async executeTool(call:{name:string;input:unknown},signal?:AbortSignal){
      const staff=call.name==='audit_staff_records'
      const tasks=call.name==='summarize_tasks'
      const finance=call.name==='reconcile_receivables'
      const compare=call.name==='compare_attached_workbooks'
      try{
        if(!staff&&!tasks&&!finance&&!compare&&call.name!=='merge_attached_workbooks')throw Error('未知的附件操作。')
        if(!call.input||typeof call.input!=='object'||Array.isArray(call.input))throw Error('请检查附件选择。')
        const args=call.input as {indexes?:unknown;keys?:string[]}
        if(Object.keys(args).some(k=>staff||tasks||finance||k!=='indexes'&&(!compare||k!=='keys')))throw Error('请仅提供附件序号和核对字段。')
        const {paths,skipped}=chooseSources(deps.getAttachments(),args.indexes)
        if(compare&&(!Array.isArray(args.keys)||!args.keys.length||args.keys.some(k=>typeof k!=='string'||!k.trim())))
          throw Error('请指定用于匹配的共同列名。')
        const result=await deps.run(paths,staff?'staff':tasks?'tasks':finance?'reconcile':compare?args.keys!:null,signal)
        const message=result.message+(skipped.length?'\n跳过非表格材料：'+skipped.join('、'):'')
        return {output:message,zxSourceReceipt:message,summary:message.split('\n')[0],
          mutated:result.importedSheets>0,isError:!!result.partial}
      }catch(error){
        const reason=error instanceof Error?error.message:'读取附件失败。'
        // Native errors may contain local paths. Never send them back to the model.
        const safe=/[a-z]:[\\/]|\\\\|file:|^\w*Error:|^IPC/i.test(reason)?'无法读取材料，请核对文件格式和访问权限。':reason.slice(0,400)
        const message=(compare||finance||tasks||staff?'核对未完成。':'未导入。')+safe
        return {output:message,zxSourceReceipt:message,summary:message,isError:true,mutated:false}
      }
    },
  }
}
