type Copy = { title: string; analysis: string; advice: string }

export const sectionPrompt = [
  '每次解读只有总结、知悉、关注三段，每项一个自然段。只输出JSON对象 {"title":"总结正文","analysis":"知悉正文","advice":"关注正文","sources":["证据英文键"]}。三个字段都不用换行，不写标签、编号、Markdown或另外的标题。',
  '总结（title）：用一句完整的话说最重要的发现、可考虑的方向或暂不处理的理由。约30字。让读者单看这一句也明白重点，不用命令语气或直接定性。',
  '知悉（analysis）：写至少两句完整的话，用句号分隔。把关键事实和对工作的意义放在同一段。先讲与总结相关的事实，再用一句话解释它为什么重要。约80字，区分记录和推测，避免重复总结。',
  '关注（advice）：用“建议”“可以考虑”或“不妨”引出一项可执行的安排，写明何时需要调整或怎样看出进步。约60字。无需干预时可建议维持现状，写出重新考虑的条件。没有依据不要编造风险。',
].join('\n')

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
    const points = analysis.split(/[。！？；]/).map(s => s.trim()).filter(Boolean)
    if (new Set(points).size < 2 || /^(建议|不妨|可以考虑)?(持续|后续|重点|进一步)?(关注|跟进|观察|核实)(变化|情况|效果)?[。！]?$/.test(advice))
      throw Error('format')
  }
  return { title, analysis, advice }
}

export function readingSections(value: Copy) {
  const {title, analysis, advice} = normalizeReading(value)
  return [['总结',title],['知悉',analysis],['关注',advice]] as const
}
