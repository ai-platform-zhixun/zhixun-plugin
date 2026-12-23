import type { ShowMessage, ShowOpen, ShowSave } from './web-dialogs'

/**
 * The real Electron dialogs the web dialog patch falls back to outside a
 * browser-tab dispatch. A web-only run (KnowWork's embedded editor) has no
 * window of its own: a dialog no browser tab asked for (an error box, a
 * background check) would pop up as a bare Electron window on the machine, so
 * there it is answered "cancel" and logged instead.
 */
export function nativeDialogs(
  d: { showSaveDialog: ShowSave; showOpenDialog: ShowOpen; showMessageBox: ShowMessage },
  webOnly: boolean,
): { nativeSave: ShowSave; nativeOpen: ShowOpen; nativeMessage: ShowMessage } {
  if (!webOnly) {
    return {
      nativeSave: d.showSaveDialog.bind(d),
      nativeOpen: d.showOpenDialog.bind(d),
      nativeMessage: d.showMessageBox.bind(d),
    }
  }
  const unseen = (what: string, text: unknown): void =>
    console.warn(
      `[web] web-only run: no ${what} dialog shown (${String(text ?? '').slice(0, 120)})`,
    )
  const errorBox = d as unknown as { showErrorBox: (title: string, content: string) => void }
  errorBox.showErrorBox = (title, content) => unseen('error', `${title}: ${content}`)
  return {
    nativeSave: async (options) => (unseen('save', options.title), { canceled: true }),
    nativeOpen: async (options) => (
      unseen('open', options.title),
      { canceled: true, filePaths: [] }
    ),
    nativeMessage: async (options) => (
      unseen('message', options.message),
      { response: options.cancelId ?? 0 }
    ),
  }
}

/**
 * A web-only run has no desktop of its own either: revealing a just-exported
 * file in the file manager, or opening it with a local app, would happen on
 * the server machine (Finder popping up on a shared host). There those calls
 * only log.
 */
export function silenceShell(
  shell: { showItemInFolder?: unknown; openPath?: unknown } | undefined,
  webOnly: boolean,
): void {
  if (!webOnly || !shell) return
  const unseen = (what: string, path: unknown): void =>
    console.warn(`[web] web-only run: not ${what} on this machine (${String(path ?? '')})`)
  shell.showItemInFolder = (path: string) => unseen('revealing', path)
  shell.openPath = async (path: string) => (unseen('opening', path), '')
}
