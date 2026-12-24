import {requestText,restrictedRequest} from './office-intent.ts'

// The employee's instruction is the only source of write authority. Never
// inspect tool arguments, workbook content or an attached skill for intent.
export type SheetAuthority =
  | {kind:'read'|'edit'|'newSheets'|'chart'|'selection'}
  | {kind:'cell';address:string}
  | {kind:'tasks';people?:true;chart:'none'|'auto'|'column'|'bar'|'unsupported'}
  | {kind:'merge';append:boolean}
  | {kind:'report';report:'difference'|'reconcile'|'staff'}

export function sheetAuthority(instruction:string):SheetAuthority{
  const request=requestText(instruction)
  const text=request.replace(/\s+/g,'')
  const read={kind:'read'} as const
  if(!text||/只读|仅供审阅|不改表|不写入|只(?:需|要)?(?:回答|回复|读|看|检查|核对|分析|列出|给出|查询|查账)|仅(?:回答|回复|检查|核对|分析|列出|查询)|(?:等|待|经)(?:我|本人)?确认|确认后再|先别|如何|怎么(?:样)?(?:改|修|合并|生成|新建|操作|做|画|删除|设置)|能否|是否可以|修改建议|建议怎么|操作步骤|read[- ]?only|donot(?:edit|change|modify|write)/i.test(text))return read
  if(/(?:能不能|可不可以|吗[?。]?$|[?]$|确认前|不(?:进行|做任何|做|要做任何)修改|仅查看|只核查|请说明|解释一下)/.test(text))return read
  // A noun such as 修改记录 or 合并单元格 in an inspection is not a request to edit.
  if(/^(?:请|帮我|请帮我)?(?:检查|核查|查看|分析|看看|说明|核对|比对|对比|比较|查询|统计)/.test(text)&&
    !/(?:并|再|然后|同时|接着|顺便|[，,。;])(?:请|帮我|直接)?(?:把|将|改|修|写入|创建|新建|删除|添加|生成|清理|在新|填入|合并|替换|标记|标红|调整)/.test(text))return read
  const newSheets=/(?:新建|新增|创建|添加|插入)(?:一张|一个)?[^,。;]{0,12}(?<!图)表(?!格)|(?:在|到|于|另建)(?:一张|一个)?新(?:工作)?表/.test(text)
  // Exclusions such as “不要修改其他单元格” constrain an explicit edit.
  const actions=text.replace(/(?:不要|别|禁止|不得|请勿|无需|不允许)(?:再|直接|实际)?(?:动|改动?|修改|更改|写入|编辑)(?:其他|其它|其余)[^,。;]*/g,'')
  const remaining=newSheets?actions.replace(/(?:不要|别|禁止|不得|请勿|无需|不允许)(?:动|改动?|修改|更改|写入|编辑)(?:原|源)(?:工作)?(?:表|数据)/g,''):actions
  // Both GenOffice shortcuts and model tools must see the same restriction.
  if(restrictedRequest(newSheets?request.replace(/(?:不要|别|禁止|不得|请勿|无需|不允许)(?:动|改动?|修改|更改|写入|编辑)(?:原|源)(?:工作)?(?:表|数据)/g,''):request))return read
  if(/(?:不要|不用|禁止|不得|请勿|无需|不允许|不能|(?<!分)别|不可|暂不|不做)(?:再|直接|实际|自动|任何|执行|进行|做|对[^,。;]{1,12}){0,2}(?:动|改|修|添|更新|编辑|写(?!死)|操作|删|替换|新建|导入|合并|创建|更改|更动|生成|绘制|制图|调整|排序|清空|清除|筛选|移动|新增|插入|填|设置|去重|美化|做任何)/.test(remaining))return read
  // Only a written task roll-up can consume the whole attachment batch.
  const tasks=/(?:任务|事项|报送|演练|整改|培训)/.test(actions)&&
    /(?:生成|新建|制作|创建|做一张|整理成|汇总成|形成)[^,。;]{0,20}(?:进度汇总表|任务汇总表|报送汇总表|任务进度表|部门汇总表|事项汇总表|整改汇总表|演练汇总表|培训汇总表)/.test(actions)
  if(tasks){
    if(/是否|可否|建议|怎么|仅查看|先不|不想|不需|不必|别做|别生成|不做|先看|暂缓|请勿|不要|禁止|暂不|不用|无需|仅供|不生成/.test(remaining))return read
    const draw=/(?:画|绘制|生成|制作|插入|添加|创建|配|做)[^,。;]{0,10}图|制图/.test(actions)&&!/不画|不制图/.test(actions)
    const filtered=/选区|当前表|本工作表|只处理|仅处理|只取|仅取|只合并|仅合并|仅统计|只统计|筛选|只看|排除|仅限|只汇总|只用|仅用|按月|按周|逾期|趋势|排名|前\d+/.test(actions)
    const chart=filtered||draw&&/折线|饼|环形|散点|面积|雷达|组合|堆叠|按完成率|完成率图|完成率的|完成率画|按比例|占比/.test(actions)?'unsupported'
      :!draw?'none':/条形|横向|横条/.test(actions)?'bar':/柱状|柱形/.test(actions)?'column':'auto'
    const people=/逐人|每人|按工号|按人员|按员工|人员进度/.test(actions)
    return people?{kind:'tasks',chart,people:true}:{kind:'tasks',chart}
  }
  if(/人力核查表|人事核查表/.test(actions)){
    if(/是否|可否|建议|怎么|先不|不想|不需|不必|先看|暂缓|请勿|不要|禁止|暂不|不用|无需|仅供|不生成/.test(remaining))return read
    return /(?:生成|创建|新建|制作)(?:一张|一份)?(?:人力|人事)核查表/.test(actions)?{kind:'report',report:'staff'}:read
  }
  const report=actions.match(/(?:新建|新增|生成|创建|输出到|写入|制作|另建)(?:一张|新的?|三张|一份)?(?:工作表|表格)?(?:附件|考勤|应收)?(对账结果表|对账报表|核平表|差异清单|差异明细表)/)
  if(report&&!/能否|是否|可否|怎么|如何|建议|仅查看|先看|暂缓|不必|不需要|请勿|不要|禁止|暂不|不用|无需/.test(remaining))
    return {kind:'report',report:/对账|核平/.test(report[1])||/应收|银行流水/.test(actions)?'reconcile':'difference'}
  if(/对账结果表|对账报表|差异清单|差异明细表|核平表/.test(actions)&&!newSheets)return read
  // Merging files does not authorize arbitrary cell edits or rewriting a source.
  if(/附件|工作簿|文件|多表|多份|[两二三四五六七八九十\d]+份/.test(actions)&&
    /导入|追加|拼接|合并(?!单元格|区域|建议|方案)/.test(actions)&&
    !/合并单元格|合并区域|如何|能不能|是否|能否|建议|步骤|方案/.test(actions)){
    return {kind:'merge',append:/按行|纵向|上下拼接|追加|一张|同一[个张]?表|合并明细|合成一[个张]?表/.test(actions)}
  }
  if(newSheets)return {kind:'newSheets'}
  if(/(?:生成|创建|新建|绘制|插入|制作|画|做).{0,16}(?:图表|柱形图|柱状图|条形图|折线图|面积图|饼图|环形图|散点图|雷达图|组合图|张图)|制图/.test(actions))return {kind:'chart'}
  if(!/(?:修改|只改|仅改|改为|改成|更改|修复|修正|纠正|写入|填入|填写|填充|设置|设为|更新|替换|删除|清空|清除|清理|新建|新增|创建|生成|制作|建立|整理成|合并|导入|插入|添加|移动|重命名|调整|美化|排序|筛选|拆分|去重|转为|转换|计算并|标记|标红|加粗|冻结|编辑|粘贴|复制|绘制|重做|撤销|^(?:edit|write|update|create|change|add|insert|delete|set|fix|merge))/i.test(actions))return read
  if(/(?:有没有|是否|有无|为什么|为何|哪些|哪里|谁|何时|能不能|吗[?。]?$|[?]$)/.test(actions))return read
  const target=actions.match(/(?:修改|写入|更新|更改|把|将|只改|仅改)(?:单元格)?(\$?[A-Z]{1,3}\$?[1-9]\d*)(?![\dA-Z:])/i)
  if(target)return {kind:'cell',address:target[1].replaceAll('$','').toUpperCase()}
  if(/选区|选中(?:的)?(?:区域|单元格)/.test(actions))return {kind:'selection'}
  return {kind:'edit'}
}

type Operation={op:string;sheetId?:string;address?:string;start?:string;values?:unknown;dataRange?:string}
function point(value:string){
  const match=/^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(value)
  if(!match)return
  const col=[...match[1].toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)
  return {row:Number(match[2]),col}
}
function within(range:string,address:string,rows=1,cols=1){
  const [start,end=start,extra]=range.split(':')
  const a=point(start),b=point(end),c=point(address)
  return !!(a&&b&&c&&!extra&&c.row>=a.row&&c.col>=a.col&&c.row+rows-1<=b.row&&c.col+cols-1<=b.col)
}

// These operations have a single destination sheet. Exclude cuts, workbook
// names and structural operations that can also change an existing sheet.
const reportOps=new Set(['set_cell','set_formula','set_range','fill_range','format_range','add_chart',
  'set_col_width','set_row_height','set_freeze','merge_cells','add_table','set_page_setup','add_conditional_format'])

export function permitsSheetBatch(grant:SheetAuthority,ops:readonly Operation[],original:ReadonlySet<string>,
  active:string,selection:string){
  if(grant.kind==='read'||grant.kind==='tasks'||grant.kind==='merge'||grant.kind==='report'||!ops.length)return false
  if(grant.kind==='edit')return true
  return ops.every(op=>{
    if(grant.kind==='newSheets')return op.op==='add_sheet'||
      !!op.sheetId&&!original.has(op.sheetId)&&reportOps.has(op.op)
    if(!active||op.sheetId!==active)return false
    if(grant.kind==='chart')return op.op==='add_chart'&&(!selection||op.dataRange===selection)
    const range=grant.kind==='cell'?grant.address:selection
    if(!range||selection&&grant.kind==='cell'&&!within(selection,range))return false
    if(op.op==='set_range'&&op.start&&Array.isArray(op.values)&&op.values.length){
      return op.values.every((row,i)=>Array.isArray(row)&&row.length>0&&within(range,op.start!,i+1,row.length))
    }
    return ['set_cell','set_formula','clear_cell'].includes(op.op)&&!!op.address&&within(range,op.address)
  })
}
