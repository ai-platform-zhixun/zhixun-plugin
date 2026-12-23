import type { Editor } from '@tiptap/core'
import './ai-busy.css'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { AiBusyFrames } from './ai-busy-frame'

/**
 * "The AI is working here" marker: the top-level blocks an embedding host's
 * agent is about to rewrite get one dashed frame per run and a label
 * (ai-busy-frame.ts), so a person editing elsewhere in the document sees where
 * not to type while the agent works. Laid over the editor: nothing is written
 * to the document, the undo history or the dirty state. The host sets and
 * clears it (host-bridge.ts).
 */

export interface AiBusyRange {
  /** first and last top-level block index, inclusive */
  start: number
  end: number
  /** shown on the first block of the range */
  label?: string
}

const MAX_RANGES = 50
const MAX_LABEL = 80

export const aiBusyKey = new PluginKey<AiBusyRange[]>('aiBusy')

/** keep only well-formed ranges from an untrusted message */
export function sanitizeAiBusyRanges(raw: unknown): AiBusyRange[] {
  if (!Array.isArray(raw)) return []
  const out: AiBusyRange[] = []
  for (const item of raw.slice(0, MAX_RANGES)) {
    const { start, end, label } = (item ?? {}) as Record<string, unknown>
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue
    if ((start as number) < 0 || (end as number) < (start as number)) continue
    out.push({
      start: start as number,
      end: end as number,
      ...(typeof label === 'string' && label.trim()
        ? { label: label.trim().slice(0, MAX_LABEL) }
        : {}),
    })
  }
  return out
}

/** replace the marked ranges (an empty list clears the marker) */
export function setAiBusy(view: EditorView, ranges: AiBusyRange[]): void {
  view.dispatch(view.state.tr.setMeta(aiBusyKey, ranges).setMeta('addToHistory', false))
}

export function aiBusyRanges(state: EditorState): AiBusyRange[] {
  return aiBusyKey.getState(state) ?? []
}

/**
 * Add the marker's plugin to a live editor; returns the removal. Registered
 * only while a host page owns the AI (host-bridge.ts installs it), so the
 * editor's own extension list stays upstream's.
 */
export function registerAiBusy(editor: Editor): () => void {
  editor.registerPlugin(
    new Plugin<AiBusyRange[]>({
      key: aiBusyKey,
      state: {
        init: () => [],
        // block indexes, not positions: the host re-sends the ranges as its
        // agent moves on, so they are kept as given across document edits
        apply: (tr, value) => (tr.getMeta(aiBusyKey) as AiBusyRange[] | undefined) ?? value,
      },
      view: (view) => new AiBusyFrames(view, aiBusyRanges),
    }),
  )
  return () => {
    if (!editor.isDestroyed) editor.unregisterPlugin(aiBusyKey)
  }
}
