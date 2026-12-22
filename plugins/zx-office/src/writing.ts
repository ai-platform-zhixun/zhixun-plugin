/** Only complete, protocol-free HTML blocks can be previewed or adopted. */
const block = /^(?:h[1-6]|p|ul|ol|table|pre|blockquote|formula)$/i
const inline = /^(?:li|strong|em|u|s|a|br|thead|tbody|tr|th|td|code|img|span|b|i)$/i
const protocol = /(?:<|&lt;|\\u003c|＜)\s*\/?\s*(?:[|｜]\s*)?(?:[\w.-]+:)?(?:tool(?:[\s_｜|.-]*(?:calls?|use|response|results?))?|function(?:[\s_-]*call)?|invoke|parameter|arguments|think|assistant|system|im_start|DSML)\b|["'](?:tool_calls?|function_call)["']\s*:|["']name["']\s*:\s*["'](?:write_document|insert_content|apply_ops|replace_blocks)["']/i

/** @param text Generated content. @returns Whether a tool envelope leaked into the reply. */
export function hasProtocol(text: string): boolean {
  return protocol.test(text)
}

/** @param raw Cumulative writer deltas. @returns Safe prefix and a forced partial flag for an unfinished tail. */
export function writerFragment(raw: string): { text: string; complete?: false } {
  const html = raw.trim().replace(/^\x60\x60\x60(?:html)?\s*/i, '').replace(/\s*\x60\x60\x60$/, '')
  const stack: string[] = []
  let end = 0
  let cursor = 0
  for (const match of html.matchAll(/<([^<>]*)>/g)) {
    const gap = html.slice(cursor, match.index)
    if ((!stack.length && gap.trim()) || gap.includes('<')) break
    const tag = /^([/]?)([a-z][a-z0-9]*)(?:\s[^<>]*)?\/?$/i.exec(match[1]!)
    if (!tag) break
    const name = tag[2]!.toLowerCase()
    if (tag[1]) {
      if (stack.pop() !== name) break
    } else {
      if (!block.test(name) && (!stack.length || !inline.test(name))) break
      if (name !== 'br' && name !== 'img') stack.push(name)
    }
    cursor = match.index + match[0].length
    if (stack.length === 0) {
      const part = html.slice(end, cursor)
      if (hasProtocol(part)) break
      if (part.replace(/<[^>]*>/g, '').trim() || /<img\s/i.test(part)) end = cursor
    }
  }
  const text = html.slice(0, end)
  // Do not return complete:true. The transport may still report a token limit.
  return end && end === html.length ? { text } : { text, complete: false }
}

/** @param error Transport error. @returns True for a transient failure before any usable block arrived. */
export function retryWriter(error: string): boolean {
  return /empty (?:reply|stream)|timeout|timed out|network|ECONNRESET|fetch failed|网络|超时|格式异常|无有效正文|连接中断|响应提前中断|服务暂时不可用/i.test(error)
    && !/401|403|429|quota|额度|密钥|授权|限流|鉴权|认证|权限|请求受限/i.test(error)
}

export function writingFailure(error:string){
  if(/401|403|权限|授权|鉴权|认证/i.test(error))return '模型访问被拒绝，请检查账号权限。原文已保留。'
  if(/429|quota|额度|限流|请求受限/i.test(error))return '模型请求受限，请稍后重试。原文已保留。'
  if(/timeout|timed out|超时/i.test(error))return '等待正文超时，未写入新内容。请稍后重试。'
  if(/network|connect|ECONNRESET|fetch failed|网络|连接中断|响应提前中断/i.test(error))return '接收正文时连接中断，未写入新内容。请检查连接后重试。'
  if(/404|模型或服务地址不可用/.test(error))return '当前模型或服务地址不可用，请核对模型设置或重新选择。'
  if(/操作格式不完整/.test(error))return '模型返回的操作格式不完整，未执行修改。'
  if(/超过模型上限/.test(error))return '内容超过模型上限，请精简材料或缩小处理范围。'
  if(/服务暂时不可用/.test(error))return '模型服务暂时不可用，请稍后重试。'
  if(error==='error'||/格式异常|无有效正文/.test(error))return writingNotice.invalid
  return writingNotice.failed
}

/** Chinese messages use the existing native assistant reply and partial-draft actions. */
export const writingNotice = {
  session: '会话已失效，智询已停写。请重新打开本文会话。',
  conflict: '你修改了正在生成的内容，智询已停写。当前正文已保留，请检查后保存，续写时请指定起点。',
  rewrite: '整篇改写期间原文有变化，智询已停写。请核对当前正文后再修改。',
  discarded: '已放弃本次未完成的草稿。你可以重新生成。',
  adopted: '已采用部分草稿。请检查末段，继续时请说明从哪里续写。',
  failed: '未收到有效正文。请检查网络或模型设置后重新生成。',
  invalid: '未收到有效正文，已拦截异常格式。请重新生成。',
  stopped: '已停止生成，未写入新草稿。',
} as const

/** A continuation can use only the previously validated block prefix. */
export function continuationPrompt(instruction:string, prefix:string):string {
  return [instruction,'以下是已完成正文的末尾，仅供衔接。只输出尚未写完的后续 HTML 块，不要重复已有标题和段落。',
    prefix.slice(-6000)].join('\n')
}

/** Drop an exact replay of complete preceding blocks at the resume boundary. */
export function joinDraft(prefix:string, next:string):string {
  if (!prefix) return next
  if (next.startsWith(prefix)) return next
  if (!next || prefix.endsWith(next) || prefix.startsWith(next)) return prefix
  // Linear suffix/prefix match, even for repetitive tables. Only complete
  // block boundaries may be shared across two model requests.
  const length=Math.min(prefix.length,next.length)
  const pattern=next.slice(0,length)
  const failure=new Uint32Array(length)
  for(let i=1,j=0;i<length;i++){
    while(j && pattern[i]!==pattern[j])j=failure[j-1]!
    if(pattern[i]===pattern[j])j++
    failure[i]=j
  }
  let overlap=0
  for(let i=prefix.length-length;i<prefix.length;i++){
    while(overlap && prefix[i]!==pattern[overlap])overlap=failure[overlap-1]!
    if(prefix[i]===pattern[overlap])overlap++
  }
  return prefix+next.slice(overlap).trimStart()
}
