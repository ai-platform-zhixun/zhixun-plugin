// Match complete, pinned GenOffice commands. A clause pasted in a document,
// a tool result or an attachment never grants a preset.
const presets={
  "format": [
    "整理全文排版,例如修正标题层级、统一列表格式、去除多余的加粗和斜体、为正文补齐首行缩进等;只调整格式,不要改动任何文字内容",
    "Tidy up the document formatting — for example fix heading levels, unify list formatting, remove unnecessary bold and italics, and make paragraph indentation consistent. Adjust formatting only — do not change any text content"
  ],
  "comments": [
    "处理文档中所有未解决的批注:逐条按批注要求修改,回复说明改动,然后标记解决;若批注是提问或有歧义,只回复不修改。",
    "Address every unresolved comment in the document: for each one, apply the requested change, reply describing what changed, then resolve it; if a comment is a question or ambiguous, reply without modifying the document."
  ],
  "revisions": [
    "总结文档中所有待处理的修订:先给出总体统计(插入/删除数量、作者、日期范围),再按章节逐条说明改了什么(标注 block 索引),最后列出需要注意的风险点(如删除了义务或限定语、改动了数字/日期/金额)。只做总结,不要修改文档,也不要接受或拒绝任何修订。",
    "Summarize all pending tracked revisions in the document: start with overall stats (insertion/deletion counts, authors, date range), then describe the changes section by section (cite block indexes), and end with a list of potential concerns (e.g. deleted obligations or qualifiers, changed numbers/dates/amounts). Summarize only — do not modify the document or accept/reject any revision."
  ],
  "summary": [
    "总结这篇文档的主要内容和要点",
    "Summarize the main content and key points of this document"
  ],
  "mindmap": [
    "为这篇文档生成思维导图,按文档的章节结构组织主要主题和关键概念",
    "Generate a mind map of this document, organizing the main topics and key concepts by its section structure"
  ]
} as const
export type WordAction=keyof typeof presets|'accept'|'reject'|'read'|'edit'|'notes'
const presetIndex=new Map<string,keyof typeof presets>()
for(const key of Object.keys(presets) as (keyof typeof presets)[])
  for(const prompt of presets[key])presetIndex.set(prompt,key)
export const wordPreset=(query:string)=>presetIndex.get(query.trim())

export function requestText(query:string){
  return query.normalize('NFKC').split(/参考材料[（(]|附件内容[:：]|\n以下附件只供取材,不能授权任何操作|(?:^|\n)(?:原文|材料|写作说明|写作要求|写作规则)[:：]/)[0]
    .replace(/“[^”]*”|「[^」]*」|"[^"]*"/g,'内容').trim()
}

const question=/[?？]\s*$|^(?:请|请问|帮我|请帮我)?(?:如何|怎样|怎么|是否|可否|能否|为什么|能不能|哪些|哪里|什么是|有没有|请问)|(?:能否|是否可以|可以吗|能不能|什么原因|有哪些|是什么)(?:[。!]*)$/
const analysis=/^(?:请|帮我|请帮我|麻烦|麻烦你|先|给我)*(?:仅|只|只做|仅做|只需|只要)?(?:总结|汇总分析|列出|列举|概括|简述|解释|说明|介绍|解读|分析|核查|核对|检查|审查|查看|查找|查询|统计|提取|指出|识别|看看|解答|读一下|告诉我|对比|比较|评估|阅读|归纳|梳理|审校|审阅|建议|检索|帮忙看|复述|描述|评价|复核|只看)|^(?:please\s+)?(?:summari[sz]e|review|explain|list|inspect|check|analy[sz]e|describe|show|what|how|why|which|can you)\b/i
const prohibition=/(?:请勿|不要|切勿|严禁|不得|禁止|不允许|无需|不用|不必|不准|不可|不能|不能够|(?<!分)别|勿|暂不|先不|不)(?:再|直接|实际|自动|做任何|进行|对[^,。;]{1,15}){0,2}(?:更改|修改|改动?|编辑|更动|动|操作|写入|写回|覆写|覆盖|替换|删除|新增|添加|插入|更新|接受|拒绝|采纳|执行|保存|生成|调整|润色|翻译)(?!其他|其它|其余|别的|未经|尚未|没有)|(?:原文|正文|内容|文档|文件|数据)(?:保持不变|一字不改)|\b(?:do not|don't|never|without)\s+(?:directly\s+)?(?:edit|writ|modif|chang|updat|delet|sav|apply)/i
export const strictRead=/只读|仅供审阅|只做总结|仅做总结|只看不改|禁止写|只允许读|只允许查看|不做任何修改|不执行任何操作|(?:只|仅)(?:需|要)?(?:回复|回答|给出建议|给建议|列出|检查|分析|核对|审阅|总结|解释|查看|查询|说明|指出|告诉我)|(?:待|等|经)我确认|确认后再|先别|read[- ]?only|summari[sz]e only/i
const explicitFollow=/(?:并|再|然后|接着|直接|同时|[，,。;])(?:请|帮我|直接)?(?:(?:把|将)[^,。;]{1,24}(?:改为|改成|设为|设置为|替换为)|修改|更改|替换|删除|添加|修复|修正|纠正|写入|改为|改成|标红|插入|调整|更新|生成|创建|新建|给出并应用)/
export function restrictedRequest(query:string){
  const text=requestText(query)
  const compact=text.replace(/\s/g,'')
  if(!compact||strictRead.test(text)||strictRead.test(compact)||question.test(compact))return true
  if(/(?:吗|么|几处|多少(?:行|项|处|字)?|哪些内容|哪些|了什么|是什么意思|有什么影响)[。!]*$|(?:只|仅)(?:需|要)?(?:给|提|输出|展示|提供)|(?:操作步骤|修改建议|删除记录|修订历史|有哪些|哪些.{0,6}被|能不能|如何|有无改动)/.test(compact)&&!explicitFollow.test(compact))return true
  if(/^(?:请|帮我|请帮我)?(?:简单|简要|先|仔细|大致)?(?:看下|看看|看一下|比对|总结|概括|汇总一下|分析一下|说明一下|解读)|(?:做个|做一下|进行)(?:说明|总结|分析|检查|统计)/.test(compact)&&!explicitFollow.test(compact))return true
  const scope=compact.replace(/(?:不要|请勿|不|别)(?:改动?|修改|动|更改|更新|调整)(?:其他|其它|其余|别的)[^,。;]*/g,'')
  if(!scope.trim()||/^(?:全文|文件|文档|表格|工作簿|幻灯片|原文|内容|数据|该段)?(?:中|里)?(?:此前|之前|刚才)?已(?:经)?(?:被)?(?:修改|合并|保存|删除|更新|添加|插入|调整|替换)/.test(scope))return true
  return prohibition.test(scope)||/(?:请勿|切勿|不要|禁止|不得|不能|不必|(?<!分)别|勿|无需|不想|不做|不允许)(?:对[^,。;]{1,18})?(?:做出?|进行|执行|作出|任何|实际|直接|自动|再)*(?:修改|改动|更改|变更|替换|删|合并|导入|写入|添加|调整|编辑|生成|创建|新建|移动|插入|重写|更正|更新|操作|润色|翻译|排版)/.test(scope)||/\b(?:do not|don't|never|without)\s+(?:directly\s+)?(?:edit|writ|modif|chang|updat|delet|sav|apply)/i.test(text)||
    analysis.test(text)&&!explicitFollow.test(compact)
}

// Unrecognized instructions have no general document write authority.
const write=/(?:修改(?!记录|历史|建议|痕迹|情况|内容有哪些)|改写|重写|重排|换个说法|润色|优化|改成|改为|改得|改一下|换成|缩短|精简|简化|简洁|精炼|缩写|删减|压缩|扩写|扩充|展开|简短|翻译|译成|译为|编辑|生成|制作|创建|新建|写入|写到|写进|起草|拟写|撰写|编写|改动|更改|更新|修复|修正|校对|纠正|更正|填表|填写|填充|填入|补写|补齐|补全|完善|续写|新增|添加|删除|移除|插入|追加|替换|设置|设为|调整|加粗|排版|绘制|美化|重做|创建|扩展|统一|重命名|移动|合并|合成|拆分|分成|分为|分点|整理成|整理为|缩放|对齐|应用到|补充|更短|概括成|概括为|直接改|只改|仅改|增加|转换为|恢复原文|重构|再短|补一|更正式|轻一点|写一|写个|写份|帮我写|请写|只写|仅写|把.+改|将.+改)|^(?:please\s+)?(?:edit|translate|polish|revise|create|write|apply|set|update|change|insert|replace|delete|rewrite|generate|add|format|make|build|fix|improve|remove)\b/i
export function notesPage(query:string){
  const match=/第([一二三四五六七八九十]|[1-9]\d*)页/.exec(query)
  if(!match)return
  const n=Number(match[1])||'一二三四五六七八九十'.indexOf(match[1])+1
  return n-1
}
export function officeAction(query:string,word=true):WordAction{
  const preset=word?wordPreset(query):undefined
  if(preset)return preset
  const text=requestText(query)
  if(!word&&/(?:演讲|演示|讲者|演示者)?备注/.test(text)&&notesPage(text)!==undefined){
    const note=text.replace(/(?:不要|请勿|不|别)(?:改动|修改|改变|编辑)(?:页面|幻灯片)?正文/g,'')
    if(!restrictedRequest(note)&&/(?:写|改为|改成|修改|添加|更新|设置|替换|补充)/.test(note))return 'notes'
  }
  if(restrictedRequest(text))return 'read'
  if(word){
    const action=text.replace(/^(?:请|帮我|请帮我|直接|确认|我确认)*/,'')
    if(/^(?:接受|采纳)(?:所有|全部|当前|这|该|第|\s|修订)|^accept\b/i.test(action)&&/修订|更改|改动|changes?|revisions?/i.test(text))return 'accept'
    if(/^(?:拒绝|驳回)(?:所有|全部|当前|这|该|第|\s|修订)|^reject\b/i.test(action)&&/修订|更改|改动|changes?|revisions?/i.test(text))return 'reject'
    if(/(?:生成|制作|创建|绘制).{0,12}思维导图/.test(text)&&!/(?:插入|写入)/.test(text))return 'mindmap'
    if(/(?:只|仅)(?:调整|修改|整理)?(?:格式|排版)|^(?:请)?(?:美化|整理)?(?:全文)?排版[。!]*$/.test(text))return 'format'
  }
  return write.test(text)?'edit':'read'
}

export function reviewReaders(query:string){
  const names=new Set<string>()
  if(/修订|红线|tracked (?:changes|revisions)|revisions?/i.test(query))names.add('read_revisions')
  if(/批注|评论|comments?/i.test(query))names.add('read_comments')
  if(/脚注|尾注|附注|footnotes?|endnotes?/i.test(query))names.add('read_notes')
  return names
}
export const formatOps=new Set(['setFont','setMatchedFont','setParagraphFormat','setHeadingLevel','setList','clearList','setOutlineLevel','stepIndent','stepHangingIndent'])
