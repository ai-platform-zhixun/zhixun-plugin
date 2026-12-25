import { isNoAction, noAction } from './reading-sections.ts'
// One writing policy for every built-in reading, including overview and cross-card responses.
export const advisoryPolicy = [
  '本次所有解读都用建议式语气。只陈述可核对的时间、数量、任职和登记事实。标题可提出一项具体建议或概括客观变化，不替主管下结论。',
  '推测要留有余地。事实可直说，不强加“可能”。不用“确认、证实、证明、这说明、必然、必须、应当”。具体行动以“建议”“可以考虑”“不妨”开头。无需处理时直接说“目前无需特别关注。”。',
].join('\n')

const optional =
  /可能|或许|也许|不妨|建议|可以考虑|可考虑|可结合|可从|可进一步|可关注|有助于|有机会|有望|有待|是否|未必|或与|或因|若|如果|尚难|不宜|不足以|不能仅凭/
const absolute =
  /(?:本人|该员工|他|她)(?:修改|改动|改|撰写|提出)了哪|确认|证实|(?:已|可以|可|足以)确定|肯定(?:能|会|是)|可认定|已认定|应该|一定(?:能|是|要)|(?:建议|可以考虑)(?:直接)?(?:晋升|提拔|辞退|任命|调岗)|(?:已|已经|足以)掌握|已证明|足以证明|这(?:就)?(?:表明|说明|证明|意味着)|可以断定|可判定|显然|无疑|毋庸置疑|必然|一定会|必须|务必|应当|理应|不得不|(?:^|[，。；：\s])(?:请立即|须|应(?!急|用|对|聘|收|付|答))|(?:建议|可以考虑)(?:立即|强制)|(?:已|完全|足以|能够独立)(?:能|经|独立)?(?:胜任|掌握|具备)|(?:不具备|不能胜任|不胜任|能力不足|表现较差)/
const inference =
  /导致|造成|源于|归因于|意味着|表明|证明|反映出|说明了|说明其|正是|可见|体现了|具备|胜任|擅长|能力强|能力弱|工作饱和|人手不足|人员不足|工作量过大|缺乏|效率低|有优势|优势在于|需要(?:加强|调整|安排|补充|改善|提升)/

export function naturalTone(value: string) {
  return value
    .replace(/建议(?:可以考虑|可考虑)/g, '可以考虑')
    .replace(/可以考虑(这(?:可能|或许|也许))/g, '$1')
    .replace(/(?:或许|也许)可能/g, '可能')
}

export function assertAdvisory(value: string, analysis = false) {
  const text = value.replace(/\s+/g, '')
  if (absolute.test(text)) throw Error('format')
  for (const sentence of value.split(/[。！？；\n]/)) {
    if (inference.test(sentence) && !optional.test(sentence)) throw Error('format')
  }
  const paragraphs = value.trim().split(/\n+/)
  if (analysis && paragraphs.length > 1 && !optional.test(paragraphs.slice(1).join(''))) throw Error('format')
}

// Only soften an action after ruling out definitive judgments. Never prefix a rejected claim.
export function suggest(value: string, requireAction = false) {
  const text = value.trim()
  assertAdvisory(text)
  if (isNoAction(text)) return noAction
  // Do not turn a statement of fact into a recommendation by prefixing it.
  if (requireAction && (!/^(?:建议|可以考虑|可考虑|不妨)/.test(text) ||
    /^(?:建议|可以考虑|可考虑|不妨)(?:目前没有|现有记录|本月已有|这位员工已|该员工已|暂未|暂无)/.test(text))) throw Error('format')
  if (/^(?:建议|可以考虑|可考虑|不妨)/.test(text)) return text
  if (
    /^(?:可以|可)(?:先|从|结合|对照|通过|查|看|选|用|将|把|请|让|在|核|取|抽|参考|询问|尝试|重点|关注|进一步)/.test(
      text,
    )
  )
    return '可以考虑' + text.replace(/^可以?/, '')
  if (/[？?]$/.test(text)) return '可以考虑询问“' + text + '”'
  if (/^(?:该员工|他|她|人员|团队|项目|可能|这)/.test(text)) throw Error('format')
  return '建议' + text.replace(/^请(?=核|查|对照|比|选|取|留意|关注|说明|先|查看|结合)/, '')
}
