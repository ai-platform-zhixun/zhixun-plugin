import { readFileSync } from 'node:fs'

/** Keep the installed preview and its runtime paired across builds. */
export const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a release version')
