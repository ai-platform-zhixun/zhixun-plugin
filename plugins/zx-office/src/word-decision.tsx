{activePartial && (
          <div className="ai-queue ai-partial-card" role="group" aria-label="处理未完成的草稿">
            <div className="ai-queue-head">
              <strong className="ai-queue-title" role="status">
                {activePartial.stopped?'已暂停生成':activePartial.stalled?'未能继续生成':'生成中断'}
              </strong>
              <button type="button" className="ai-queue-discard" onClick={()=>showDraft.current?.()}>查看草稿</button>
            </div>
            <div className="ai-queue-hint">
              {activePartial.canResume?'草稿仍在正文中。可以从末尾继续，或只采用已有内容。':'已达到本轮长度上限。请先核对草稿，再决定是否采用。'}
            </div>
            <div className="ai-queue-foot" style={{flexWrap:'wrap',gap:8}}>
              <button type="button" className="ai-queue-discard" onClick={()=>decidePartial(false)}>放弃</button>
              <button type="button" className={activePartial.canResume?'ai-queue-discard':'ai-queue-send'} onClick={()=>decidePartial(true)}>采用</button>
              {activePartial.canResume&&<button type="button" className="ai-queue-send" onClick={()=>decidePartial('resume')}>继续生成</button>}
            </div>
          </div>
        )}
