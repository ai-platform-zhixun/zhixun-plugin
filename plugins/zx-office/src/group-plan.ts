export function isReportRequest(input:string) {
  const hasDeck = /pptx?|幻灯片|演示文稿|演示稿|汇报稿|汇报材料|presentation|slide deck/i.test(input)
  if (!hasDeck || /追加|插入|修改|改写|润色|美化|翻译|如何|怎么做|教我|先问|先.{0,6}(大纲|提纲)|只.{0,4}(大纲|提纲)|不要生成|不用生成|自由设计|不用集团|不使用集团|自定义风格|墨绿|红色主题|暗色|append|insert|edit\b/i.test(input)) return false
  return /生成|创建|做|制作|输出|写|出一份|起草|编制|设计|新建|整理|汇报|create|build|make|prepare|generate/i.test(input)
}

export function requestedCount(input:string) {
  const match=input.match(/(\d{1,3}|[一二两三四五六七八九十]{1,3})\s*(?:页|张幻灯片|slides?\b)/i)
  if(!match)return undefined
  const digits='零一二三四五六七八九'
  const n=match[1].replace('两','二')
  if(/^\d+$/.test(n))return Number(n)
  if(!n.includes('十'))return digits.indexOf(n)
  const [hi,lo]=n.split('十')
  return (hi?digits.indexOf(hi):1)*10+(lo?digits.indexOf(lo):0)
}
