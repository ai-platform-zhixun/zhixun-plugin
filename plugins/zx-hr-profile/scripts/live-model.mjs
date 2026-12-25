import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

export async function liveHost(checkout) {
  const root = resolve(checkout)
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
    const routes = []
    const checks = []
    const host = {
      get(k) {
        if (k === 'llm')
          return {
            resolveCallConfig: (route) => ctx.llm.resolveCallConfig(route),
            async *stream(options) {
              routes.push(options.model)
              const prompt = options.system ?? ''
              checks.push({
                role: prompt.includes('集团人力资源专家') && prompt.includes('证据边界'),
                advice: prompt.includes('验收信号'),
              })
              const start = Date.now()
              for await (const part of ctx.llm.stream(options)) {
                if (part.type === 'finish')
                  console.log('completion', options.model, part.reason?.kind, Date.now() - start)
                yield part
              }
            },
          }
        if (k === 'modelController')
          return {
            catalog: async () => ({
              default: { provider, model: 'mimo-v2.6-flash' },
              groups: [{ id: provider, name: 'MiMo', models: profile.models }],
            }),
          }
      },
      routes,
      checks,
      dispose: () => ctx.fiber.dispose(),
    }
    return host
  } catch (error) {
    await ctx.fiber.dispose()
    throw error
  }
}
