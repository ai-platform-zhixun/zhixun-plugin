    // Keep one mapped preview through pauses, retries and adoption. Only the native
    // tool commits, so the entire result remains one undoable edit.
    let prefix = ''
    const checkTurn = zxUnified ? window.zxCheckTurn : undefined
    const invalid = () => epoch !== writerEpochRef.current || signal?.aborted || !!notice.current
    const authorized = async () => {
      if (invalid()) return false
      if (zxUnified) {
        try {
          if (!checkTurn || window.zxCheckTurn !== checkTurn) throw Error()
          await checkTurn()
        } catch {
          if (!invalid()) notice.current = writingNotice.session
          return false
        }
      }
      return !invalid() && (!zxUnified || window.zxCheckTurn === checkTurn)
    }
    try {
      while (!invalid()) {
        const stop = new AbortController()
        writerStop.current = stop
        const requestSignal = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal
        const prompt = prefix ? continuationPrompt(user, prefix) : user
        const attempt = (repair=false) => streamText({
          transport: transportRef.current!,
          system,
          user: repair ? prompt+'\n上次未收到完整正文。请从完整的 HTML 段落或标题开始，只返回正文块，不要解释或调用工具。' : prompt,
          signal: requestSignal,
          maxChars: DOC_MAX_CHARS - prefix.length,
          extract: writerFragment,
          onProgress: (html) => {
            if (closed || requestSignal.aborted || invalid() || !html) return
            latest = joinDraft(prefix,html)
            onProgress(latest)
            if (chipTimer === null) chipTimer = setTimeout(updateChip, CHIP_UPDATE_MS)
          },
        })
        let outcome = await attempt()
        if (!prefix && outcome.status === 'empty' && !requestSignal.aborted && !invalid() &&
            (outcome.error === 'error' || retryWriter(outcome.error))) outcome = await attempt(outcome.error==='error')
        if (writerStop.current === stop) writerStop.current = null
        if (invalid()) break
        if (chipTimer !== null) clearTimeout(chipTimer)
        chipTimer = null
        const next = outcome.status === 'empty' ? prefix : joinDraft(prefix,outcome.text)
        if (!next) {
          notice.current = stop.signal.aborted ? writingNotice.stopped :
            writingFailure(outcome.status==='empty'?outcome.error:'')
          break
        }
        const advanced = next !== prefix
        prefix = next
        if (outcome.status === 'complete' && advanced && !stop.signal.aborted) {
          if (!await authorized()) break
          editorRef.current.storage.aiScopeGuard.auditHtml=prefix
          return { ok: true, html: prefix }
        }
        // Keep the last verified prefix visible while waiting for the user.
        onProgress(prefix)
        const decision = await new Promise<boolean | 'resume'>((resolve) => {
          partialResolverRef.current = resolve
          setActivePartial({
            blocks: countFragmentBlocks(prefix), stopped: stop.signal.aborted,
            stalled: !advanced, canResume: prefix.length < DOC_MAX_CHARS,
          })
        })
        if (invalid()) break
        if (!decision) {
          notice.current = writingNotice.discarded
          break
        }
        if (!await authorized()) break
        if (decision === 'resume' && prefix.length < DOC_MAX_CHARS) continue
        notice.current = writingNotice.adopted
        editorRef.current.storage.aiScopeGuard.auditHtml=prefix
        return { ok: true, html: prefix, truncated: true }
      }
      return { ok: false, error: notice.current || 'draft cancelled' }
    } finally {
      closed = true
      if (chipTimer !== null) clearTimeout(chipTimer)
      if (epoch === writerEpochRef.current) writerStop.current = null
    }
