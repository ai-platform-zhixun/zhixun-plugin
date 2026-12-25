// Only synthetic vocabulary enters the developer-provided adapter.
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { interpret } from '../src/semantic.ts'
import { safeWords } from '../src/canvas.ts'
const root = resolve(process.argv[2])
const cli = createRequire(join(root, 'apps/cli/package.json'))
const { load } = cli('js-yaml')
const { Context } = await import(pathToFileURL(cli.resolve('@deepseek-ai/cordis')))
const { default: runtime } = await import(pathToFileURL(cli.resolve('@deepseek-ai/dsh-llm')))
const adapter = await import(pathToFileURL(cli.resolve('@deepseek-ai/dsh-llm-pi-ai')))
const patch = load(await readFile(join(root, 'apps/desktop/resources/desktop-pilot.patch.yml'), 'utf8'))
const provider = 'mimo-token-plan'
const profile = patch.find((p) => p.id === 'llm-pi-ai').config.providers[provider]
assert.equal(profile.baseURL, 'https://token-plan-cn.xiaomimimo.com/v1')
assert.ok(process.env[profile.apiKeyEnv], 'Missing development key')
const ctx = new Context()
try {
  await ctx.plugin(runtime)
  await ctx.plugin(adapter, { providers: { [provider]: profile } })
  const host = {
    get: (k) => (k === 'llm' ? ctx.llm : { currentSelection: () => ({ provider, model: 'mimo-v2.6-flash' }) }),
  }
  for (const [q, current, id, op] of [
    ['用甜甜圈展示受教育程度', 'status', 'education', 'ring'],
    ['把这张图逐行列出', 'education', 'education', 'table'],
    ['每天离开办公室的走势', 'ages', 'end', 'line'],
  ]) {
    const result = await interpret(host, { current, words: safeWords(q) }, new AbortController().signal)
    assert.deepEqual(result, { id, op })
    console.log('PASS', q, result)
  }
} finally {
  await ctx.fiber.dispose()
}
