/**
 * Save shortcuts for the editors whose Save lives on the native menu.
 *
 * Sheets and Slides bind Ctrl/Cmd+S (Shift for Save As) as accelerators of the
 * Electron application menu. A browser tab has no such menu, so in web-server
 * mode the keys did nothing there and only the toolbar button saved (Docs
 * handles the keys in its own renderer and needs nothing). This maps the keys
 * to the same push the menu item sends to the editor.
 */

export interface MenuPush {
  channel: string
  args: unknown[]
}

export interface ShortcutKey {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** menu channel per app; the strings are the ones the menus send (sheets IPC_CHANNELS.menuAction, slides 'slides:menu') */
const MENU_CHANNEL: Record<string, string> = {
  sheets: 'menu:action',
  slides: 'slides:menu',
}

/** the menu push for this key press in this app, or null to leave the key alone */
export function menuShortcut(app: string, key: ShortcutKey): MenuPush | null {
  const channel = MENU_CHANNEL[app]
  if (!channel) return null
  if (key.altKey || !(key.ctrlKey || key.metaKey)) return null
  if (key.key.toLowerCase() !== 's') return null
  return { channel, args: [key.shiftKey ? 'save-as' : 'save'] }
}

/** the app a web-mode page belongs to: /<app>/?path=… */
export function appOfPage(pathname: string): string {
  return pathname.split('/')[1] ?? ''
}

/** Ctrl/Cmd+S in the editors whose Save is a native-menu accelerator (menu-shortcuts.ts) */
export function installMenuShortcuts(): void {
  const app = appOfPage(window.location.pathname)
  window.addEventListener(
    'keydown',
    (ev) => {
      const push = menuShortcut(app, ev)
      if (!push) return
      ev.preventDefault()
      const dispatch = (window as unknown as Record<string, unknown>).__genofficeWebDispatch as
        ((channel: string, args: unknown[]) => void) | undefined
      dispatch?.(push.channel, push.args)
    },
    true,
  )
}
