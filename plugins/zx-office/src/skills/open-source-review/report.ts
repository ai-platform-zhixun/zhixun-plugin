import type {Editor} from '@tiptap/core'
import type {Node as Block} from '@tiptap/pm/model'
import layout from './layout.json' with {type:'json'}
import {orderedRevisions} from './revisions.ts'
import {reportRecords} from './records.ts'
import {pairedPrerequisites} from './prerequisites.ts'
import type {Material} from '../../word-evidence.ts'

export const reviewSkill='开源技术准入评估'
const title=reviewSkill+'报告'
const compact=(s:string)=>s.replace(/\s/g,'')
type BlockAt={node:Block;pos:number}
type Cell={from:number;to:number;value:string;hint:string}
type Row={key:string;group:string;label:string;cells:Cell[];optional?:boolean}
const children=({node,pos}:BlockAt)=>{
  const out:BlockAt[]=[]
  node.forEach((child,offset)=>out.push({node:child,pos:pos+1+offset}))
  return out
}
function cell({node,pos}:BlockAt,hint:string):Cell{
  if(!node.isTextblock)throw Error('请核对模板段落结构。')
  return {from:pos+1,to:pos+1+node.content.size,value:node.textContent,hint}
}

// Use the section and table signatures. TOC blocks and the cover image vary between
// Word and the editor, so no absolute document position is trusted.
export function locate(doc:Block):Row[]|undefined{
  const blocks=children({node:doc,pos:-1})
  const tables=blocks.filter(b=>b.node.type.name==='docTable')
  const cover=blocks.slice(0,7).findIndex(b=>compact(b.node.textContent).endsWith(title))
  if(cover<1||tables.length!==13||!blocks.some(b=>compact(b.node.textContent)==='文件修订记录'))return
  const start=blocks.findIndex((b,i)=>i>blocks.indexOf(tables[0])&&compact(b.node.textContent)==='背景与引入必要性')
  if(start<0)return
  const result:Row[]=[]
  const seal=blocks.slice(0,cover-1).find(b=>b.node.isTextblock&&b.node.textContent.trim())
  const unit=blocks.slice(cover+1,blocks.indexOf(tables[0])).filter(b=>b.node.isTextblock&&b.node.textContent.trim()&&compact(b.node.textContent)!=='文件修订记录').at(-1)
  const front=[seal,blocks[cover-1],blocks[cover],unit]
  for(const [index,def] of layout.entries()){
    const {group,label,table,rows}=def
    const b=table?tables[table-1]:def.offset<0?front[index]:blocks[start+def.offset]
    if(index===0&&!b)continue
    if(!b)return
    if(table&&rows){
      const lines=children(b)
      if(lines.length!==rows.length)return
      for(const [r,labels] of rows.entries()){
        const columns=children(lines[r])
        if(columns.length!==labels.length)return
        const cells:Cell[]=[]
        for(const [c,hint] of labels.entries()){
          const column=columns[c]
          if(!hint.includes('【')&&!(table===1&&r>0)){
            if(compact(column.node.textContent)!==compact(hint))return
            continue
          }
          if(column.node.childCount!==1||!column.node.firstChild?.isTextblock)return
          const head=rows[0][c]
          cells.push(cell(children(column)[0],(head.includes('【')?'候选'+(c-1):head)+' '+(hint||rows[1][c])))
        }
        if(cells.length)result.push({key:'T'+table+'R'+r,group,label:labels.filter(t=>t&&!t.includes('【')).join('、')||group,cells,optional:table===1&&r>1})
      }
    }else if(label?.includes('【')){
      if(!b.node.isTextblock)return
      result.push({key:'P'+index,group,label:group,cells:[cell(b,label)]})
    }else if(!label||compact(label)!==compact(b.node.textContent))return
  }
  return result
}

const isBlank=(c:Cell)=>!c.value.trim()||c.value.includes('【')

// Only complete rows of a fresh template can be reconciled. Manual edits
// fix the position of every row, including during an explicit rewrite.
function reconcileTable(table:1|13,rows:Row[],changes:Map<Cell,string>,materials:Material[]){
  const target=rows.filter(row=>row.key.startsWith('T'+table+'R'))
  const template=layout.find(item=>item.table===table)?.rows
  if(!template||target.length!==template.length-1)return
  const records:string[][]=[]
  for(const [i,row] of target.entries()){
    if(row.cells.length!==template[i+1].length||row.cells.some((c,j)=>c.value.trim()!==template[i+1][j]))return
    const values=row.cells.map(c=>changes.get(c)??'')
    if(table===1&&!values.some(Boolean))continue
    if(!values.every(Boolean))return
    records.push(values)
  }
  const result=table===1?orderedRevisions(records,materials):pairedPrerequisites(materials,records.flat().join('\n'))
  if(!result)return
  target.forEach((row,r)=>row.cells.forEach((cell,c)=>{
    const value=result[r]?.[c]
    if(value)changes.set(cell,value)
    else changes.delete(cell)
  }))
}

const headings=['必要性','选型','合规','管理','风险','审议']
export function scope(rows:Row[],request:string){
  const q=compact(request)
  if(/(?:先|仅)(?:审阅|核对|提意见|评审)|(?:确认|同意|批准)后再?(?:改|修|写)|暂不(?:写|改|修)|不(?:要|得|许|必)(?:直接)?(?:改|写|动)(?:正文|文档|原文|稿件)|不要改正文|不(?:得|要|许)(?:修改|改动|写入)(?:正文|文档|原文)|严禁改写文档|先列问题|只(?:读|审|检查|分析|核对|给|提|回答|讨论)|[？?]$/.test(q)||
    !/填|撰写|写入|起草|编写|生成|完成|完善|修订|修改|更正|修正|调整|更新|优化|整理|只写|只改|补齐|补充|改为|重写|改写|形成|出稿/.test(q))return []
  const comparison=rows.find(r=>/^T4R[1-6]$/.test(r.key)&&q.includes(r.label))
  if(comparison&&/行|单元格/.test(q)&&/只|仅/.test(q)){
    const cells=comparison.cells
    if(/候选(?:方案)?[甲一1]/.test(q))return [{...comparison,cells:[cells[1]]}]
    if(/候选(?:方案)?[乙二2]/.test(q))return [{...comparison,cells:[cells[2]]}]
    if(/现有方案/.test(q)&&!q.includes('候选'))return [{...comparison,cells:[cells[0]]}]
    if(q.includes('候选'))return [{...comparison,cells:cells.slice(1)}]
    return [comparison]
  }
  const limited=/(?:仅|只)(?:对|需|要|在|按|写|改|填|修|处理|完善|更新|整理|补|调整|生成|起草|重写)/.test(q)
  const groups=new Set<string>()
  const positive=q.split(/不要|不改|不动|其余|其他内容|保留|严禁/)[0]
  for(const [i,g] of headings.entries())if(new RegExp('第['+'一二三四五六'[i]+(i+1)+']章').test(positive))groups.add(g)
  if(/封面|封皮|修订记录|申报信息|基本信息/.test(positive))groups.add('基本信息')
  if(/附录/.test(positive))groups.add('附录')
  if(/安全|2\.4/.test(positive)&&!/除.*(?:2\.4|安全)|不含.*安全/.test(positive)||
    groups.has('选型')&&!/除.*(?:2\.4|安全)|不动安全|不含.*安全/.test(q))groups.add('安全')
  if(/必要性/.test(positive))groups.add('必要性')
  if(/法律|合规/.test(positive))groups.add('合规')
  if(/风险评估/.test(positive))groups.add('风险')
  if(/引入后管理/.test(positive))groups.add('管理')
  if(/技术选型|比选/.test(positive))groups.add('选型')
  if(/审议事项/.test(positive))groups.add('审议')
  const linked=/受更正影响|补件.*更新|按更正/.test(q)
  const whole=linked||/全文|全篇|整篇|整稿|完整|所有|六章|整份|全稿/.test(q)
  const constrained=limited||(!whole&&groups.size>0)
  if(limited&&!groups.size&&!linked)throw Error('请指定需要修改的章节或选中文字。')
  const correction=/更正|纠正|改错|修正|重写|联动|修订全文|修改全文|重新生成/.test(q)
  return rows.filter(r=>linked?!['基本信息','管理'].includes(r.group):!constrained||groups.has(r.group)).filter(r=>{
    if(/不要改动|保留已核定/.test(q)&&/第一章|申报信息|责任分工|修订记录/.test(q)&&
      ['基本信息','必要性','管理'].includes(r.group))return false
    return true
  }).map(r=>({...r,cells:r.cells.filter(c=>linked||correction||isBlank(c))})).filter(r=>r.cells.length)
}

export function createReport(doc:Block,all:Row[],request:string,materials:Material[],skill:string,tracking:boolean,reviewOnly=false){
  const wanted=reviewOnly?[]:scope(all,request)
  if(tracking&&wanted.length)throw Error('请关闭修订后再批量填表。')
  const evidence=materials.filter(m=>m.purpose!=='范例').map(m=>[m.name,m.pieces.map(p=>p.text).join('\n')])
  const current=all.filter(r=>r.cells.some(c=>!isBlank(c))).map(r=>[r.key,r.label,...r.cells.map(c=>c.value)])
  const assessment={已填原文:current,本次附件:evidence}
  const records=reportRecords(materials)
  const pending=new Map<string,{c:Cell;hint:string;optional:boolean}>()
  for(const row of wanted)for(const [i,c] of row.cells.entries()){
    const column=all.find(r=>r.key===row.key)?.cells.indexOf(c)??i
    const key=row.key+(row.key.startsWith('T')?'C'+(column+1):'')
    const instruction=c.hint.replace('注明数据来源及统计周期','注明原始来源和实测记录日期，无统计周期不得推算')
      .replace('说明为什么现在需要引入','说明为何现在提请审议，仅建议满足前置条件后按申请范围试用')
    const hint=[row.group,row.label,instruction].filter((s,i,a)=>a.indexOf(s)===i).join(' ').replace(/[【】]/g,'')
      +(c.hint.includes(title)?'，填组件名，系统追加报告标题':'')
      +(key==='P6'&&records.opening?'，本段须含附件指定的人工核定原句，保留句末标点，不能移到后文或表格':'')
      +(row.key.startsWith('T1R')?'，只取按日期排序的第'+row.key.slice(3)+'次登记原文，状态仅用 C、M 或 D，无该次登记则整行留空':'')
      +(row.key.startsWith('T13R')?'，有两项启动前置任务时，本行只填第'+row.key.slice(4)+'项及对应人员，不能合并两项':'')
    const narrow=wanted.length===1&&row.key.startsWith('T4R')&&request.includes('峰值')
    pending.set(key,{c,hint:narrow?hint+'，仅校正原有峰值数字，保留原单位和原句，不扩写':hint,optional:!!row.optional})
  }
  const changes=new Map<Cell,string>()
  const revising=wanted.some(r=>r.cells.some(c=>!isBlank(c)))
  const system=()=>skill+'\n'+(!wanted.length?
    '只在对话中回答或审阅，不修改文档。逐处对照证据，明示章节或表格、原文、偏差、影响及建议。':
    pending.size?(revising?'校正已有稿。只改错误字段，未受影响的已填字段一律返回空字符串保留原文，禁止顺带润色。':'')+'直接调用 fill_assessment。只输出工具定义中的字段，每个编号对应一个单元格或段落。按材料原样保留关键值和人名。仅写替换文字，不带编号、栏目名、方括号或格式标记。封皮组件行保留“开源技术准入评估报告”。未使用的修订行填空字符串。其他缺件写待核及影响。正文每段约80字，表格每格尽量不超过45字，保留必要证据。不要逐条复述要求。':
    '正文已写入，简述实际结果和待核事项，提醒另存。')
  const tool=()=>({name:'fill_assessment',description:'填写指定报告区域，参数名就是字段编号。每个值是一段文字或单格内容。',
    inputSchema:{type:'object',additionalProperties:false,
      properties:Object.fromEntries([...pending].map(([key,{hint,optional}])=>[key,{type:'string',description:hint+(optional?'，无此记录留空':'')}])),
      required:[...pending.keys()]}})
  function apply(editor:Editor,fields:Record<string,unknown>){
    if(doc!==editor.state.doc||!editor.isEditable||editor.view.composing||!pending.size)return failed('编辑状态变化或本轮已完成，未重复写入。')
    const errors:string[]=[]
    for(const [key,item] of pending){
      const {c,optional}=item
      const supplied=(isBlank(c)?records.index(key):undefined)??fields[key]
      const raw=typeof supplied==='string'?supplied.replace(/[\t\r\n]+/g,' ').trim():supplied
      if(optional&&(raw===undefined||raw==='')||!isBlank(c)&&raw===''){pending.delete(key);continue}
      if(typeof raw!=='string'||!raw.trim()||raw.length>(key.startsWith('T')?280:400)||/【|】|[\u0000-\u001f]|<\w+>|(?:会议|委员会)已(?:同意|批准|决定)/.test(raw)){
        errors.push(key)
        continue
      }
      const value=raw.trim()
      const issue=key==='P6'&&records.opening&&!value.includes(records.opening)
        ?'首段缺少附件指定的人工核定原句，请逐字保留含标点的原句':records.invalid(value)
      if(issue){errors.push(key+'（'+issue+'）');continue}
      if(c.hint.includes(title)&&value===title){errors.push(key);continue}
      const v=c.hint.includes(title)&&!value.includes(title)?value+' '+title:value
      if(v!==c.value)changes.set(c,v)
      pending.delete(key)
    }
    if(errors.length)return failed('暂未写入。请只补齐剩余字段。精简到每格100字以内，去掉填报括号，勿虚构会议决定。'+errors.slice(0,10).join('、'))
    reconcileTable(1,all,changes,materials)
    reconcileTable(13,all,changes,materials)
    if(!changes.size)return failed('没有需要修改的内容。')
    const tr=editor.state.tr
    for(const [c,v] of [...changes].sort(([a],[b])=>b.from-a.from)){
      const slice=tr.doc.slice(c.from,c.to)
      let unsafe=false
      slice.content.forEach(n=>{if(!n.isText||n.marks.some(m=>/revision|insert|delete|comment|field/i.test(m.type.name)))unsafe=true})
      if(unsafe||tr.doc.textBetween(c.from,c.to)!==c.value)return failed('存在修订、域或原文变化，请先核对。')
      tr.replaceWith(c.from,c.to,editor.schema.text(v,slice.content.firstChild?.marks))
    }
    editor.view.dispatch(tr)
    if(!editor.state.doc.eq(tr.doc))return failed('请核对文档保护和编辑状态。')
    const summary='已更新 '+changes.size+' 处，尚未保存。'
    return {summary,output:summary,mutated:true}
  }
  return {mode:'assessment' as const,doc,context:'',assessment,system,apply,tools:()=>pending.size?[tool()]:[]}
}
function failed(output:string){return {summary:'未写入评估报告',output,mutated:false,isError:true}}
