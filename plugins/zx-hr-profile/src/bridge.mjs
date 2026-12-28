import { methodLabel, usesExamples } from './methods.ts'
import { execFile } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { isAbsolute, join, resolve } from 'node:path'
import { createHash } from 'node:crypto'

async function localSource(env) {
  const primary = env.DSH_PRIMARY_RUNTIME
  const packaged = primary && isAbsolute(primary)
    ? resolve(primary, '..', '..', 'zhixun-hr-profile', 'data')
    : undefined
  const bundled = packaged && await stat(packaged).then(s => s.isDirectory(), error => {
    if (error.code !== 'ENOENT') throw error
    return false
  })
  const fallback = env.ZHIXUN_HR_PREVIEW_FALLBACK === '1'
  const dir = (!fallback && env.ZHIXUN_HR_DATA_DIR) ||
    (bundled && packaged) || env.ZHIXUN_HR_DATA_DIR || fileURLToPath(new URL('../data/', import.meta.url))
  const executable = (!fallback && env.ZHIXUN_HR_PYTHON) ||
    (bundled && join(packaged, 'python', 'python.exe')) || env.ZHIXUN_HR_PYTHON
  if (!isAbsolute(dir) || (executable && !isAbsolute(executable))) throw Error('local configuration')
  return { bundled: dir === packaged, file: join(dir, 'engine', 'hr-data.duckdb'), executable: executable || 'python.exe' }
}

// Only the local host chooses the interpreter and data directory.
export async function query(request, signal) {
  if (process.platform !== 'win32') throw Error('desktop')
  signal.throwIfAborted()
  const { bundled, file, executable } = await localSource(process.env)
  const input = Buffer.from(JSON.stringify(request)).toString('base64')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PYTHON/i.test(key)))
  env.ZHIXUN_HR_BUNDLED = bundled ? "1" : "0"
  const output = await new Promise((resolve, reject) => {
    const child = execFile(
      executable,
      ['-PB', '-X', 'utf8', '-', file],
      { env, windowsHide: true, timeout: 18000, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8', signal },
      (error, stdout) => error ? reject(Error('local data')) : resolve(stdout),
    )
    child.stdin.on('error', () => reject(Error('local data')))
    child.stdin.end("INPUT='" + input + "'\n" + __HR_FILE_READER__, 'utf8')
  })
  const value = JSON.parse(output)
  if (
    !['simulation', 'local'].includes(value.edition) ||
    !((value.version === 'V1.3-20261219' && value.model === '1.3' && value.date === '2026-12-19') ||
      (value.edition === 'local' && value.version === 'V2.1-20261130' && value.model === '2.0' &&
       value.date === '2026-11-30' && ['a231078f3b91bc5bb38b34405f5daf76','9d51800983a440345caafc0808aa2d20',
         'f9de9fc36c0a6b1bcee4be806648d712'].includes(value.revision)) ||
      (value.edition === 'local' && value.version === 'V2.1-20261228' && value.model === '2.0' &&
       value.date === '2026-12-28' && ['74e6acd5de0b2774c72ea7b7de80cdd1',
         'c8ecbf9eaac7a576c220f23af22c32a8', 'c05cb4a729db53ff71f1926ccf3f36be', 'ce7cb0ef1b48eb1ed2482dfbee6f5379',
         '79464dda8c9ab20aa9c7c30b6e8c4821'].includes(value.revision)) ||
      (value.edition === 'simulation' && value.version === 'V2.1-20261130' && value.model === '2.0' &&
       value.date === '2026-11-30' && ['1da6f1d1ea062ce8dc3947d6f6633378','dc3251a4ac46c53082b944761cb57ace',
         'bbcd3128baa76876538a6cc8795ca795','6afb36823f03c7921d0f060f0cee5aa8','00e8ea128e21159cac813b9c0386ed2f'].includes(value.revision))) ||
    !/^[0-9a-f]{32}$/.test(value.revision) ||
    JSON.stringify(value.path) !== JSON.stringify(request.path ?? []) ||
    JSON.stringify(value.tags) !== JSON.stringify(request.tags ?? [])
  )
    throw Error('version')
  return value
}

export function readGuide(id) {
  if (!methodLabel(id)) throw Error('skill')
  const base = new URL('../skills/' + id + '/', import.meta.url)
  const load = async (path) => (await readFile(new URL(path, base), 'utf8')).replaceAll('\r\n', '\n')
  return Promise.all([load('SKILL.md'), usesExamples(id) ? load('references/examples.md') : undefined])
    .then(([rules, examples]) => {
      const header = /^---\nname: ([a-z-]+)\ndescription: [^\n]+\n---\n([\s\S]+)$/.exec(rules)
      if (header?.[1] !== id || !header[2].trim()) throw Error('skill')
      if (examples !== undefined && (examples.match(/^### /gm) ?? []).length !== 3) throw Error('skill')
      const guide = examples === undefined ? rules : rules + '\n' + examples
      // Digest both sources together so an example cannot be swapped independently.
      if (typeof __HR_GUIDES__ !== 'undefined' && __HR_GUIDES__[id] !== createHash('sha256').update(guide).digest('hex'))
        throw Error('skill')
      return guide
    })
    .catch(() => { throw Error('skill') })
}
