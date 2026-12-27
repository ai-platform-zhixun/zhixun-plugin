type Copy = { title: string; analysis: string; advice: string }

export const sectionPrompt = [
  '你是熟悉业务的人力专家，正在向一位没有看过报表的领导当面汇报。先说人或事情怎么样，依据是什么，再说现在要不要处理。读起来像日常说话，别像填表。只输出JSON对象 {"title":"总结正文","analysis":"知悉正文","advice":"关注正文","sources":["证据英文键"]}。各项一个自然段，不写标签、编号或Markdown。',
  '总结：一句话把重点说透，最好不超过28字，最多40字。一句说明经历有何特点、能力集中在哪里或表现有何变化。不要把操作步骤、指派任务或练习写进标题。不要只写主题，不要用指令，不要问问题。概括经验时说“做过什么”，用姓名或岗位区分个人贡献和团队成果，面向管理者说明可承担哪些职责。总结与关注不能是同一提议重复两遍。',
  '知悉：只讲支持总结的一两条事实，一句话讲明白就停。优先说做过什么、前后差在哪里，不重复结论、不展开推理、不附免责声明。通常40至60字，最多88字。用普通话回答“您为什么这么看”，不写尚无评价记录之类的旁枝。读给外行听，把“口径”说成“怎么算、哪些能放在一起比”，“交付”说成“写出什么、给谁用”。不要罗列资格、工时和日期。',
  '关注：先判断眼下有没有具体事项需要处理。没有就只写“目前无需特别关注。”，不再追加例行检查、培训或假想风险。证据不足时说明缺少的关键依据，不把没记录说成没问题。确有安排才写一项建议，直接从“建议”或“可以考虑”开头，点明谁在什么时候具体做什么，最好不超过45字，最多68字。别说加强、跟进、持续关注。不要重复总结。',
].join('\n')

export const noAction = '目前无需特别关注。'

export function isNoAction(text: string) {
  return /^(?:目前|暂时|当前)?(?:无需特别关注|暂无需要特别关注的事项|无需额外处理|不需要额外处理|不用处理)[。.]?$/.test(text.trim())
}

const prefix = /^(?:【(总结|知悉|关注)】|(?:\*\*)?(总结|知悉|关注)(?:\*\*)?(?:[：:]\s*|[\s　]+|$))\s*/
const embedded = /(?:【(?:总结|知悉|关注)】|(?:^|[\s。；])(?:\*\*)?(?:总结|知悉|关注)(?:\*\*)?[：:])/
function paragraph(value: string, label: string) {
  if (typeof value !== 'string') throw Error('format')
  let text = value.trim()
  const match = prefix.exec(text)
  if (match) {
    if ((match[1] ?? match[2]) !== label) throw Error('format')
    text = text.slice(match[0].length).trim()
  }
  if (!text || embedded.test(text)) throw Error('format')
  // Previous snapshots used line breaks between the facts and their interpretation.
  return text.replace(/\s*[\r\n\u2028\u2029]+\s*/g, (gap, index, source) =>
    /[。！？；，、：.!?]$/.test(source.slice(0, index)) ? '' : '。')
}

export function normalizeReading(value: Copy, layered = false): Copy {
  const title = paragraph(value.title, '总结')
  const analysis = paragraph(value.analysis, '知悉')
  const advice = paragraph(value.advice, '关注')
  if (new Set([title, analysis, advice]).size !== 3) throw Error('format')
  if (layered) {
    // One key fact is enough. Reject isolated dashboard counters, not short explanations.
    if (/值得关注|引起重视|需要关注|有待核实|建议关注$/.test(title) || title.length > 40 || /[。！!：:；;].|[？?]/.test(title) || analysis.length > 88 || advice.length > 68 ||
      /^(?:在岗|在册|记录|共|合计|登记)\s*\d+\s*(?:人|项|条|次)[。.]?$/.test(analysis) ||
      /^(建议|不妨|可以考虑)?(持续|后续|重点|进一步)?(关注|跟进|观察|核实|加强管理|加强培养)(变化|情况|效果)?[。！]?$/.test(advice))
      throw Error('format')
  }
  return { title, analysis, advice }
}

export function readingSections(value: Copy) {
  const {title, analysis, advice} = normalizeReading(value)
  return [['总结',title],['知悉',analysis],['关注',advice]] as const
}
