import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'

/** A file-backed conversation may have no ordinary Session. Keys are opaque to the shell. */
export interface WorkbenchHit {
  key: string
  sessionId?: string
  title: string
  context: string
}

export interface WorkbenchHistory {
  sessionIds: ReadonlySet<string>
  search(query: string, signal: AbortSignal, limit: number): Promise<readonly WorkbenchHit[]>
  open(key: string): Promise<void>
}

/** Project only the sidebar. Keep the original search, archive and manual order snapshots intact. */
export function historyRows(list: SessionListState, workspaces: readonly WorkspaceView[], hidden?: ReadonlySet<string>) {
  if (!hidden?.size) return { list, workspaces }
  const byId = { ...list.byId }
  for (const id of list.ids) if (hidden.has(id)) delete byId[id]
  return {
    list: { ...list, ids: list.ids.filter(id => !hidden.has(id)), byId },
    workspaces: workspaces.flatMap(group => {
      const sessionIds = group.sessionIds.filter(id => !hidden.has(id))
      if (sessionIds.length === group.sessionIds.length) return [group]
      return sessionIds.length ? [{ ...group, sessionIds }] : []
    }),
  }
}
