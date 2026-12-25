import { methodLabel, usesExamples } from './methods.ts'
import { setTimeout as pause } from 'node:timers/promises'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

// The Windows validation distro can shut down within seconds of the last command.
// Keep one empty stdin open for at most one snapshot lifetime. No HR data or polling.
export function connectorSession(signal, run = execFile) {
  let child
  signal.addEventListener('abort', () => child?.stdin?.end(), { once: true })
  return () => {
    if (signal.aborted || child || process.platform !== 'win32') return
    try {
      const current = run(
        join(process.env.SystemRoot, 'System32', 'wsl.exe'),
        ['-d', 'Ubuntu-D-Validation', '--exec', '/usr/bin/timeout', '300', '/bin/cat'],
        { windowsHide: true, timeout: 305000, maxBuffer: 4096 },
        () => {
          if (child === current) child = undefined
        },
      )
      child = current
      child.stdin?.on('error', () => {})
    } catch {
      // An unavailable idle session must never discard a successful read.
    }
  }
}

// The desktop dev connector is separately installed for the current Windows user.
// Never accept a binary, script, credential or arbitrary tool name from the panel.
export async function query(request, signal) {
  if (process.platform !== 'win32') throw Error('desktop')
  const source = (await readFile(join(homedir(), '.zhixun', 'hr-20261219', 'hr-studio-031.py'), 'utf8')).replaceAll(
    '\r\n',
    '\n',
  )
  if (createHash('sha256').update(source).digest('hex') !== __HR_ADAPTER__) throw Error('adapter')
  const invoke = () =>
    new Promise((resolve, reject) => {
      const child = execFile(
        join(process.env.SystemRoot, 'System32', 'wsl.exe'),
        [
          '-d',
          'Ubuntu-D-Validation',
          '--exec',
          '/usr/bin/docker',
          'exec',
          '-i',
          'ai-hr-weknora-hr-stats-1',
          'python3',
          '-IB',
          '-',
        ],
        { windowsHide: true, timeout: 18000, maxBuffer: 512 * 1024, encoding: 'utf8', signal },
        (err, stdout, stderr) => {
          if (!err) return resolve(stdout)
          // Startup failures alone may be retried. Never retry a denied or malformed response.
          const starting =
            /database system is starting up|ConnectionRefusedError|container .* is not running|Cannot connect to the Docker daemon/i.test(
              stderr,
            )
          reject(new Error(starting ? 'starting' : 'connector'))
        },
      )
      child.stdin.on('error', reject)
      child.stdin.end("INPUT='" + Buffer.from(JSON.stringify(request)).toString('base64') + "'\n" + source)
    })
  const output = await invoke().catch(async (error) => {
    if (error.message !== 'starting' || signal.aborted) throw error
    await pause(1000, undefined, { signal })
    return invoke()
  })
  const value = JSON.parse(output)
  if (
    value.edition !== 'simulation' ||
    value.version !== 'P1-20261219.1' ||
    value.date !== '2026-12-19' ||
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
