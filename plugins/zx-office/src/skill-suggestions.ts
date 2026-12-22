import type {Catalog} from './skill-request.ts'

type Editor='docs'|'sheets'|'slides'
type Guide={editor:Editor;name:string;match:RegExp;reason:string;example:string}
export const guides:Guide[]=[
  {editor:'docs',name:'公文校核',match:/(公文|请示|通知|函件|通报|文号|主送机关)/,reason:'核对文种、主送对象和依据，列出缺失项',example:'检查这份请示的行文依据'},
  {editor:'docs',name:'审阅修改',match:/润色|审阅|修改措辞|调整语气|修订|病句|歧义/,reason:'标出歧义并说明修改理由，保留原始数字',example:'润色选中段落，保留专业术语'},
  {editor:'sheets',name:'数据核对',match:/重复的?(记录|行|值|项|数据)|去重|空值|缺失值|核对数据|数据清洗|异常值/,reason:'定位重复、空值和异常记录，保留原表',example:'找出订单号重复的行'},
  {editor:'sheets',name:'公式审查',match:/公式|除零|循环引用|跨表引用|#REF!|#DIV\/0!/i,reason:'检查公式引用、范围和除零，定位问题单元格',example:'检查合计公式是否漏行'},
  {editor:'slides',name:'指标口径校验',match:/指标口径|核对单位/,reason:'核对指标来源、单位和可比范围',example:'检查汇报中的指标口径是否一致'},
  {editor:'slides',name:'经营复盘',match:/经营复盘|销售复盘|经营分析|业绩复盘|门店复盘/,reason:'按经营主题区分事实、风险与行动建议',example:'用本月销售数据做经营复盘'},
  {editor:'slides',name:'集团汇报选版',match:/集团汇报|选择版式|自动排版|版式规划|汇报材料|汇报PPT/i,reason:'按整稿内容匹配图表和版式，检查连续重复',example:'为集团汇报规划版式'}
]

export function recommend(kind:Editor,draft:string,catalog:Catalog){
  const s=draft.trim()
  if(s.length<4||/不要|不用|无需|禁止|别用|不需要|不使用|自由设计|只改|仅修改|是什么|有什么用|如何使用|怎么用/.test(s))return
  const available=catalog.entries.filter(e=>!catalog.hidden.includes(e.name))
  const explicit=available.filter(e=>e.name.length>=2&&s.includes(e.name)&&/(使用|选用|调用|按|运行)[「“\s]*$/.test(s.slice(0,s.indexOf(e.name))))
  if(explicit.length===1)return explicit[0]
  if(explicit.length)return
  const choices=guides.filter(g=>g.editor===kind&&g.match.test(s)&&available.some(e=>e.name===g.name&&e.description.startsWith('内置 · ')))
  if(choices.length===1)return available.find(e=>e.name===choices[0].name)
}
