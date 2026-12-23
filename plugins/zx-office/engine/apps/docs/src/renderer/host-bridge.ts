import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import type { Editor } from '@tiptap/core'
import { navigateToBlock } from './ai/doc-nav'
import { getSelectionScope } from './ai/protocol'
import { registerAiBusy, sanitizeAiBusyRanges, setAiBusy } from './editor/ai-busy'

/**
 * Host page bridge: the editor embedded in another page's iframe (web-server
 * mode), with that page owning the AI.
 *
 * - "Ask AI" on a selection hands the selection and the instruction to the
 *   host (`genoffice:ai-edit`) instead of the built-in panel;
 * - the host can scroll to a block (`genoffice:reveal-block`, e.g. from a
 *   "what changed" list) and mark the blocks its agent is working on
 *   (`genoffice:ai-busy`).
 *
 * Off unless the editor URL names the host origin (`?host=<origin>`) and the
 * editor really is framed by that origin; messages from any other window or
 * origin are ignored, and replies go to that origin only.
 */

const SELECTION_TEXT_MAX = 4000

export interface AiEditSelection {
  startBlockIndex: number
  endBlockIndex: number
  isRange: boolean
  text: string
}

export interface AiEditMessage {
  type: 'genoffice:ai-edit'
  instruction: string
  /** true: run now; false: add to the host's pending edits */
  send: boolean
  selection: AiEditSelection
}

/** the embedding page's origin when a host owns the AI (shared with the other editors) */
export { hostAiOrigin as hostOrigin } from '@genoffice/ui'
import { hostAiOrigin as hostOrigin } from '@genoffice/ui'

export function selectionForHost(editor: Editor): AiEditSelection {
  const scope = getSelectionScope(editor)
  const { from, to } = editor.state.selection
  return {
    startBlockIndex: scope.startIndex,
    endBlockIndex: scope.endIndex,
    isRange: scope.isRange,
    text: editor.state.doc.textBetween(from, to, '\n', ' ').slice(0, SELECTION_TEXT_MAX),
  }
}

export function postAiEdit(
  editor: Editor,
  origin: string,
  instruction: string,
  send: boolean,
  win: Window = window,
): void {
  const message: AiEditMessage = {
    type: 'genoffice:ai-edit',
    instruction,
    send,
    selection: selectionForHost(editor),
  }
  win.parent.postMessage(message, origin)
}

/** Listen to the host. Returns the unsubscribe function. */
export function installHostBridge(
  getEditor: () => Editor | null,
  origin: string,
  win: Window = window,
): () => void {
  const onMessage = (event: MessageEvent): void => {
    if (event.source !== win.parent || event.origin !== origin) return
    const data = event.data as { type?: unknown; index?: unknown; ranges?: unknown } | null
    if (!data || typeof data.type !== 'string') return
    const editor = getEditor()
    if (!editor || editor.isDestroyed) return
    if (data.type === 'genoffice:reveal-block') {
      if (Number.isInteger(data.index) && (data.index as number) >= 0) {
        navigateToBlock(editor, data.index as number)
      }
    } else if (data.type === 'genoffice:ai-busy') {
      setAiBusy(editor.view, sanitizeAiBusyRanges(data.ranges))
    }
  }
  const initial = getEditor()
  const unregisterBusy = initial ? registerAiBusy(initial) : () => {}
  win.addEventListener('message', onMessage)
  win.parent.postMessage({ type: 'genoffice:ready' }, origin)
  return () => {
    win.removeEventListener('message', onMessage)
    unregisterBusy()
  }
}

/** the pending request for the built-in assistant panel (App's aiPreset state) */
type AiPreset = { text: string } | null

/**
 * When the embedding host owns the AI, every request meant for the built-in
 * assistant panel — the selection's "Ask AI", ribbon presets (Editor,
 * Translate…), the context menu, F7, the Tools menu — goes to the host
 * instead: they all start the panel by setting its preset, so wrapping that
 * one setter covers them all and App keeps its own code paths.
 */
export function useHostOwnedAi<P extends AiPreset>(
  setPreset: Dispatch<SetStateAction<P>>,
): {
  readonly origin: string | null
  readonly setPreset: Dispatch<SetStateAction<P>>
  /** the selection's "add to queue": the host's composer is the queue; true when handled */
  readonly queue: (instruction: string) => boolean
  readonly editorRef: MutableRefObject<Editor | null>
} {
  const origin = useMemo(() => hostOrigin(), [])
  const editorRef = useRef<Editor | null>(null)
  const wrapped = useCallback<Dispatch<SetStateAction<P>>>(
    (next) => {
      const editor = editorRef.current
      if (origin && editor && next !== null && typeof next === 'object' && 'text' in next) {
        postAiEdit(editor, origin, next.text, true)
        return
      }
      setPreset(next)
    },
    [origin, setPreset],
  )
  const queue = useCallback(
    (instruction: string) => {
      const editor = editorRef.current
      if (!origin || !editor) return false
      if (!editor.state.selection.empty) postAiEdit(editor, origin, instruction, false)
      return true
    },
    [origin],
  )
  return { origin, setPreset: wrapped, queue, editorRef }
}

/** give the host-owned AI the live editor and listen to the host page */
export function useHostBridge(
  hostAi: { readonly origin: string | null; readonly editorRef: MutableRefObject<Editor | null> },
  editor: Editor | null,
  tornDown: boolean,
): void {
  hostAi.editorRef.current = editor
  const { origin } = hostAi
  useEffect(() => {
    if (tornDown || !editor || !origin) return
    return installHostBridge(() => editor, origin)
  }, [tornDown, editor, origin])
}
