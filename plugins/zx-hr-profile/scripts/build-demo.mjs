import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const [input, output] = process.argv.slice(2)
const raw = await readFile(input, 'utf8')
const data = JSON.parse(input.endsWith('.html') ? raw.split('id="samples">')[1].split('</script>')[0] : raw)
for (const v of Object.values(data)) if (v.edition !== 'simulation') throw Error('Simulation fixtures only')
const css = (
  await Promise.all(
    'home views workspace report hours weknora portrait insights layout boards register network layered'
      .split(' ')
      .map((name) => readFile('src/' + name + '.css', 'utf8')),
  )
).join('\n')
const { outputFiles } = await build({
  entryPoints: ['scripts/demo-page.jsx'],
  bundle: true,
  write: false,
  minify: true,
  jsx: 'automatic',
  platform: 'browser',
  loader: { '.png': 'dataurl', '.css': 'text' },
  define: { __HR_STYLES__: '{}', __HR_DEMO_FACES__: '{}', 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'preview-only',
      setup(b) {
        b.onResolve({ filter: /layered-(employee|organization)$/ }, ({ importer }) =>
          importer.endsWith('Layered.tsx') ? { path: resolve('scripts/demo-content.js') } : undefined,
        )
        b.onLoad({ filter: /Scope\.tsx$/ }, async ({ path }) => ({
          loader: 'tsx',
          contents: (await readFile(path, 'utf8'))
            .replace('暂时无法读取 WeKnora 人力数据', '本页未收录该样本，请从上方选择演示对象')
            .replace('重新连接', '重新打开'),
        }))
        b.onLoad({ filter: /Layered\.tsx$/ }, async ({ path }) => ({
          loader: 'tsx',
          contents: (await readFile(path, 'utf8'))
            .replace('智询专业解读 · 模型分析', '智询专业解读 · 示例')
            .replace('固定快照 ·', '演示快照 ·'),
        }))
      },
    },
  ],
})
const head =
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'"><title>智询 · 人力画像页面演示</title><style>'
const extra =
  'body{margin:0;font-family:Microsoft YaHei,system-ui,sans-serif}#demo-bar{display:flex;gap:6px;padding:0 18px;height:42px;align-items:center;background:#102d4e;color:white;font-size:13px}#demo-bar button{background:transparent;color:#d8e7fc;border:0;cursor:pointer;border-radius:5px;font:inherit;padding:5px 10px;white-space:nowrap}#demo-bar button[aria-pressed=true],#demo-bar button:hover{background:#2464b0;color:white}#demo-bar strong{margin-right:15px}#demo-bar span{margin-left:auto;color:#c0d2e7;font-size:12px}#surface{height:calc(100vh - 42px)}@media(max-width:850px){#demo-bar span,#demo-bar strong{display:none}#demo-bar{overflow:auto}}'
const js = outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
await writeFile(
  output,
  head +
    css +
    extra +
    '</style><body><div id="demo"></div><script type="application/json" id="samples">' +
    JSON.stringify(data).replaceAll('<', '\\u003c') +
    '</script><script>' +
    js +
    '</script></body></html>',
)
