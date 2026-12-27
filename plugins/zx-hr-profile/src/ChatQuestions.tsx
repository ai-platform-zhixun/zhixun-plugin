import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { I } from './Charts'

// A reply keeps the request id through streaming, stop and completion.
// Only a new request resets the user's disclosure choice.
export function ChatQuestions({ turn, children }: { turn?: number | string; children: ReactNode }) {
  return turn == null ? <>{children}</> : <QuestionToggle key={turn}>{children}</QuestionToggle>
}

function QuestionToggle({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (!open) return
    const log = toggle.current?.closest<HTMLElement>('.hr-chat')
    if (log) log.scrollTop = log.scrollHeight
  }, [open])
  return (
    <>
      <button
        ref={toggle}
        type="button"
        className="hr-question-toggle"
        aria-expanded={open}
        aria-label={open ? '收起推荐问题' : '展开推荐问题'}
        onClick={() => setOpen(value => !value)}
      >
        推荐问题 <I k={open ? 'up' : 'arrow'} s={15} />
      </button>
      {open && children}
    </>
  )
}
