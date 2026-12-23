import { useEffect, useMemo } from 'react'
import { hostAiOrigin } from '@genoffice/ui'
import { showAiBusyCells, type AiBusyCells } from './ai-busy-range'
import type { ActiveSheetInfo, FrozenSelection } from './ai/tools'

/**
 * Host page bridge for the spreadsheet: the editor embedded in another page's
 * iframe (web-server mode), with that page owning the AI (see the docs app's
 * host-bridge.ts for the protocol).
 *
 * The selection bubble's "Ask AI" and the ribbon's AI actions (Translate) hand
 * the instruction and the selected range to the host (`genoffice:ai-edit`)
 * instead of opening the built-in panel. The range names its worksheet so the
 * host's agent addresses the same cells even after the user switches sheets.
 *
 * The host marks the range its agent is working on (`genoffice:ai-busy` with
 * `cells: { sheet, range, label }`; anything else clears it), drawn by
 * ai-busy-range.ts.
 *
 * Off unless the editor URL names the host origin (`?host=<origin>`) and the
 * editor really is framed by that origin.
 */

export interface SheetsHostScope {
  /** worksheet name */
  sheet: string
  /** A1 range on that sheet */
  range: string
}

export interface SheetsAiEditMessage {
  type: 'genoffice:ai-edit'
  instruction: string
  /** true: run now; false: add to the host's pending edits */
  send: boolean
  selection: { isRange: boolean; text: string; sheet?: string; range?: string }
}

/**
 * The selection the host gets, kept current by App on every render (it alone
 * knows the workbook's sheets): ExcelShell's AI entries read it when they hand
 * a request over.
 */
export const sheetsHostScope: { current: () => SheetsHostScope | null } = { current: () => null }

/** the live selection as the host sees it: its sheet's name and A1 range */
export function hostScopeOf(
  scope: FrozenSelection | null,
  info: () => Pick<ActiveSheetInfo, 'sheets'>,
): () => SheetsHostScope | null {
  return () => {
    if (!scope) return null
    const sheet = info().sheets.find((candidate) => candidate.id === scope.sheetId)
    return sheet ? { sheet: sheet.name, range: scope.a1 } : null
  }
}

/** the host's busy mark, or null when the message clears it or is malformed */
export function busyCellsOf(raw: unknown): AiBusyCells | null {
  if (!raw || typeof raw !== 'object') return null
  const { sheet, range, label } = raw as Record<string, unknown>
  if (typeof sheet !== 'string' || typeof range !== 'string' || !sheet || !range) return null
  return { sheet, range, label: typeof label === 'string' && label ? label.slice(0, 40) : 'AI' }
}

export function sheetsAiEditMessage(
  instruction: string,
  send: boolean,
  scope: SheetsHostScope | null,
): SheetsAiEditMessage {
  return {
    type: 'genoffice:ai-edit',
    instruction,
    send,
    selection: scope
      ? { isRange: true, text: '', sheet: scope.sheet, range: scope.range }
      : { isRange: false, text: '' },
  }
}

/**
 * When the embedding host owns the AI, `send` hands an AI request to it and
 * returns true; otherwise it returns false and the caller runs the built-in
 * assistant as before.
 */
export function useSheetsHostAi(): { readonly send: (instruction: string) => boolean } {
  const origin = useMemo(() => hostAiOrigin(), [])
  useEffect(() => {
    if (!origin) return
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== window.parent || event.origin !== origin) return
      const data = event.data as { type?: unknown; cells?: unknown } | null
      if (data?.type === 'genoffice:ai-busy') showAiBusyCells(busyCellsOf(data.cells))
    }
    window.addEventListener('message', onMessage)
    window.parent.postMessage({ type: 'genoffice:ready' }, origin)
    return () => {
      window.removeEventListener('message', onMessage)
      showAiBusyCells(null)
    }
  }, [origin])
  return useMemo(
    () => ({
      send: (instruction: string) => {
        if (!origin) return false
        window.parent.postMessage(
          sheetsAiEditMessage(instruction, true, sheetsHostScope.current()),
          origin,
        )
        return true
      },
    }),
    [origin],
  )
}
