// The three native editors share the pinned AgentLoop. Keep this adapter
// mechanical. Authorization and outcome decisions live in src/office-run.ts.
export function withOfficeRun(file,source,replace){
  if(!file.endsWith('/packages/agent-core/src/loop.ts'))return source
  const change=(a,b)=>{source=replace(source,a,b)}
  change('  private startTurn(retriesUsed = 0): void {',`  private zxRun
  private zxMinutes
  private zxModelTurn?: string
  private startTurn(retriesUsed = 0): void {`)
  change('    this.running = true',`    this.running = true
    this.zxMinutes=this.options.zxEditor==='docs'?this.options.skill.zxMinutes:undefined
    this.zxModelTurn=this.options.zxEditor==='sheets'||this.options.zxEditor==='slides'?crypto.randomUUID():undefined
    this.zxRun=this.options.zxOffice?.begin(this.options.zxEditor,instruction)`)
  // Deterministic minutes use the same authorization, snapshot, undo and
  // execution loop. Empty plans settle without starting a transport.
  change('      this.handle = this.options.transport.stream(',`      if(this.zxMinutes?.local){
        const tools=this.zxRun?.offer(this.options.skill.tools)??[]
        if(tools.length===1&&tools[0].name==='draft_minutes')
          this.toolCalls.push({id:crypto.randomUUID(),name:'draft_minutes',input:{}})
        queueMicrotask(()=>{
          if(generation===this.generation&&this.running&&!this.cancelled)this.settleTurn()
        })
        return
      }
      this.zxMinutes?.mark('model')
      this.handle = this.options.transport.stream(`)
  change('            this.toolCalls.push(call)',`            this.zxMinutes?.mark('arguments')
            this.toolCalls.push(call)`)
  // Retry only the current transport turn, before any of its calls were dispatched.
  change('          onError: (error) => {','          onError: (error, code) => {')
  change('              error.includes(TOOL_ARGS_DROP_MARK) &&',
    "              (error.includes(TOOL_ARGS_DROP_MARK) || code==='malformed') &&")
  change('            if ((retryEmpty || retryDrop) && !this.cancelled) {',`            if(this.zxMinutes)error=this.zxMinutes.end(/超时|timeout/i.test(error)?'timeout':'failed')
            if (!this.zxMinutes && (retryEmpty || retryDrop) && !this.cancelled) {`)
  // A completed empty Word response can use the same single correction as a
  // text-only reply. Never retry a truncated, cancelled or rejected tool batch.
  change('!this.verifyRetryUsed && this.turnText && skill.verifyResponse',`!this.verifyRetryUsed && skill.verifyResponse &&
        (this.options.zxEditor==='docs'&&skill.zxSelectionEdit
          ? zxEmptySelectionTurn
          : this.turnText)`)
  change("        this.history.push({ role: 'assistant', text: this.turnText })",
    "        if(this.turnText)this.history.push({ role: 'assistant', text: this.turnText })")
  change('    const toolCalls = this.toolCalls',`    const toolCalls = this.toolCalls
    const zxEmptySelectionTurn=this.turnStopReason==='stop'&&toolCalls.length===0
    if(this.options.zxEditor==='docs'&&this.options.skill.zxSelectionEdit&&
      (toolCalls.filter(call=>call.name===this.options.skill.tools[0]?.name).length>1||this.turnStopReason==='max_tokens'))toolCalls.length=0
    if(this.zxMinutes&&!this.cancelled){
      if(toolCalls.length>1||toolCalls.some(call=>call.name!=='draft_minutes')||this.turnStopReason==='max_tokens')
        toolCalls.length=0
      if(!toolCalls.length)this.turnText=this.zxMinutes.end()
    }`)
  change('    // Bad-input retries hit the cap:',`    // The local source receipt is already the final answer. Another transport
    // round can time out and mask a completed comparison or a partial import.
    if(this.zxRun?.hasSourceReceipt){
      this.turnText=''
      this.toolCalls=[]
      return this.finishTurn()
    }
    if(this.zxMinutes||(this.options.zxEditor==='docs'&&(this.options.skill.zxSelectionEdit||
        (this.options.skill.zxParagraph&&turnMutated)))){
      if(this.options.skill.zxParagraph)this.turnText=''
      this.toolCalls=[]
      return this.finishTurn()
    }

    // Bad-input retries hit the cap:`)
  change('          messages: [...this.history],','          zxModelTurn: this.zxModelTurn,\n          messages: [...this.history],')
  change('            this.options.skill.systemPrompt +',`            this.options.skill.systemPrompt + (this.zxRun?.system??'') +
            (retriesUsed?'请基于已执行的工具结果继续，只提交下一步未完成的操作，参数使用完整 JSON 对象并缩小批次。':'') +`)
  change('tools: this.finalizing ? [] : this.options.skill.tools,',
    'tools: this.finalizing ? [] : this.zxRun ? this.zxRun.offer(this.options.skill.tools) : this.options.skill.tools,')
  change('          skill.executeTool(call, this.abortController?.signal),',`          this.zxRun
            ? this.zxRun.execute(call,()=>skill.tools,this.abortController?.signal,()=>skill.executeTool(call,this.abortController?.signal))
            : skill.executeTool(call, this.abortController?.signal),`)
  change('      const execution = raced','      const execution = raced\n      this.zxRun?.record(execution)')
  change('      this.dropTurnLimitNote()\n      // Models often',`      this.dropTurnLimitNote()
      if(this.zxRun){
        const verified=this.zxRun.finish(this.turnText,this.cancelled?'cancelled':this.finalizing||this.turnStopReason==='max_tokens'?'limited':'done',this.options.skill.zxParagraph)
        if(verified!==this.turnText){
          this.turnText=verified
          events?.onText?.(verified)
        }
      }
      // Models often`)
  const end='this.running = false'
  if(!source.includes(end))throw Error('Missing agent termination boundary')
  return source.replaceAll(end,"this.zxMinutes?.end(this.cancelled?'cancelled':'failed'); this.zxMinutes=undefined; this.zxRun?.finish('',this.cancelled?'cancelled':'failed'); this.running = false")
}
