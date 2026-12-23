import type { WebTabContents } from './web-contents'

/** connected browser tabs by their stand-in webContents id */
const tabsById = new Map<number, WebTabContents>()

export function registerWebTab(tab: WebTabContents): void {
  tabsById.set(tab.id, tab)
}

export function unregisterWebTab(tab: WebTabContents): void {
  tabsById.delete(tab.id)
}

export function webTabById(id: number): WebTabContents | undefined {
  return tabsById.get(id)
}

/** every connected browser tab (the MCP open-documents listing walks these) */
export function webTabs(): WebTabContents[] {
  return [...tabsById.values()]
}
