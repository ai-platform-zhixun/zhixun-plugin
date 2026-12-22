import { execFileSync } from 'node:child_process'

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
}

// Each workbench owns its design. Shared tools use the root design.
function scope(path: string): string {
  return path.match(/^plugins\/[^/]+/)?.[0] ?? '公共工具'
}

function design(path: string): boolean {
  if (!path.endsWith('.md') || /(?:^|\/)(?:plans|verification|tests?|fixtures|archive|node_modules)\//i.test(path)) return false
  if (/(?:^|\/)(?:AGENTS|CLAUDE|SKILL|CHANGELOG)\.md$/i.test(path)) return false
  return /^(?:plugins\/[^/]+\/)?(?:docs\/.+|README(?:\.[\w-]+)?\.md)$/.test(path)
    || /^(?:apps\/[^/]+|packages\/[^/]+\/[^/]+)\/(?:docs\/.+|README(?:\.[\w-]+)?\.md)$/.test(path)
}

function implementation(path: string): boolean {
  if (/(?:^|\/)(?:tests?|04_test|__tests__|fixtures|coverage|dist|node_modules|\.github|\.agents)\//i.test(path)) return false
  if (/(?:^|[./-])(?:test|spec)\.[^.]+$/.test(path)) return false
  if (path.endsWith('/SKILL.md')) return true
  if (/^docs\/|\.(?:mdx?|rst|i18n\.yaml)$/.test(path)) return false
  return /^(?:apps|packages|plugins|native|vendor|python|scripts|website|src)\//.test(path)
    || path === 'package.json'
}

function verify(args: string[]): number {
  const staged = args[0] === '--staged' && args.length === 1
  const pr = args[2] === '--pr' && args.length === 3
  if (!staged && !(args[0] === '--base' && args[1] && (args.length === 2 || pr))) {
    throw Error('用法为 node scripts/check-design-sync.ts --staged 或 --base <交付前提交>')
  }
  const range = staged ? ['--cached'] : [
    git('rev-parse', '--verify', '--end-of-options', (args[1] ?? '') + '^{commit}').trim(), 'HEAD',
  ]
  const changes = git('diff', '--numstat', '-z', '--no-renames', '--no-ext-diff', ...range, '--')
  if (!changes) throw Error(staged ? '暂存区为空，请先选定本次交付文件。' : '交付范围为空，请确认基线提交。')
  const required = new Map<string, string>()
  const evidence = new Map<string, string>()
  for (const row of changes.split('\0')) {
    if (!row) continue
    const [added, , ...parts] = row.split('\t')
    const file = parts.join('\t')
    const owner = scope(file)
    if (implementation(file)) required.set(owner, file)
    if (Number(added) > 0 && design(file)) evidence.set(owner, file)
  }

  // Use the submitted head message, not GitHub's synthetic merge subject.
  if (!staged && required.size) {
    const revision = pr ? 'HEAD^2' : 'HEAD'
    const trailers = git('show', '-s', '--format=%(trailers:key=Design-unchanged,valueonly)', revision)
    for (const entry of trailers.split('\n')) {
      const split = entry.indexOf('|')
      if (split < 1) continue
      const file = entry.slice(0, split).trim()
      const reason = entry.slice(split + 1).trim()
      const owner = scope(file)
      if (evidence.has(owner) || !design(file) || !reason || /^(?:无|无变化|不涉及|无需更新|不适用|n\/?a|none)$/i.test(reason)) continue
      if (git('ls-tree', '--name-only', '-z', 'HEAD', '--', ':(literal)' + file) !== file + '\0') continue
      evidence.set(owner, file + '（设计未变，需人工复核理由）')
    }
  }

  let missing = false
  for (const [owner, example] of required) {
    const doc = evidence.get(owner)
    if (doc) console.log(owner + ' → ' + doc)
    else {
      missing = true
      console.error(owner + ' 缺少设计同步依据，涉及 ' + example + '。请更新所属 README 或 docs 中的设计说明。')
      console.error('若确认设计未变，请在交付提交末尾记录 Design-unchanged 及理由，再用 --base 核对整个交付。')
    }
  }
  if (!required.size) console.log('本次差异未识别到产品实现改动。')
  return missing ? 1 : 0
}

try {
  process.exitCode = verify(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 2
}
