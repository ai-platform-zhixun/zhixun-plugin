/**
 * Web-service-only runs: an embedding host (a desktop app that frames the
 * editors, a server that runs one service per user) wants the browser surface
 * and nothing on screen. `--web-only` / GENOFFICE_WEB_ONLY=1 keeps the shell
 * window (the tab manager and the main-process handlers still live in it)
 * but never shows it, and drops the Dock icon on macOS. Only meaningful with
 * the web server on.
 */
export function webOnlyRequested(argv: readonly string[], env: NodeJS.ProcessEnv): boolean {
  return argv.includes('--web-only') || env.GENOFFICE_WEB_ONLY === '1'
}
