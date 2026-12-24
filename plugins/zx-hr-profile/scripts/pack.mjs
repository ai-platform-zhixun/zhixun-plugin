import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
mkdirSync('release', { recursive: true })
execFileSync(
  process.execPath,
  [process.env.npm_execpath, 'pack', '--ignore-scripts', '--offline', '--pack-destination', 'release'],
  { stdio: 'inherit' },
)
