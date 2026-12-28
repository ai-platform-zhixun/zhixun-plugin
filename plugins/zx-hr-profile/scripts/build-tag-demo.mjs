import {build} from 'esbuild'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'

// Reuse the workbench UI, without a host, DuckDB, network requests or saved session data.
const dest=resolve(process.argv[2]||'release/tag-demo')
const client=await build({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client'
    import {AnalysisDemo} from './src/AnalysisDemo'
    const node=document.getElementById('workbench')
    const dark=matchMedia('(prefers-color-scheme:dark)')
    const theme=()=>node.dataset.dark=String(dark.matches)
    theme()
    dark.addEventListener('change',theme)
    createRoot(node).render(<AnalysisDemo/>)
  `},
  plugins:[{name:'demo-ratings',setup(builder){
    // The tag gallery uses only aggregate helpers from reading-basis. The desktop
    // review responder and its dependencies must never ship in the offline HTML.
    builder.onResolve({filter:/^\.\/review360\.ts$/},args=>({
      path:resolve(args.resolveDir,args.path),sideEffects:false,
    }))
    builder.onLoad({filter:/[/\\]group-performance\.json$/},async({path})=>{
      // Only aggregate counts used in the curated portrait evidence.
      const values=JSON.parse(await readFile(path,'utf8'))
      const aggregates=Object.fromEntries(['complete','excellent','good','newcomers','rated','newExcellent','newGood'].map(k=>{
        assert.ok(Number.isSafeInteger(values[k])&&values[k]>=0)
        return [k,values[k]]
      }))
      return {loader:'json',contents:JSON.stringify(aggregates)}
    })
  }}],
  loader:{'.png':'dataurl'},jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},bundle:true,write:false,
  platform:'browser',format:'iife',target:'chrome104',minify:true,metafile:true,legalComments:'inline'
})
const allowed=/^src\/((tag-mcp|SourceBrowser|McpConfig|reading-basis|employee-evidence|portrait-fields|reading-examples|group-insights|portrait-tags|TagGallery|tag-condition|ResultLibrary|demo-results|TaskConsole|demo-queue|AnalysisDemo|DemoWizard|DemoAssistant|DemoArt|TagViews|demo-catalog|demo-rules|demo-assistant)\.tsx?|brand\.png|group-performance\.json|personnel-rollup\.ts|personnel-rollup\.json)$/
const desktopOnly=/^src\/(review360|review-traits|review-comments|reading-sections|decision|employeeStory|reading|layered-model)\.ts$/
for(const file of Object.keys(client.metafile.inputs)){
  if(!file.startsWith('src/'))continue
  if(desktopOnly.test(file)){
    for(const output of Object.values(client.metafile.outputs))assert.ok(!Object.hasOwn(output.inputs,file),file)
  }else assert.match(file,allowed)
}
const style=`
*{box-sizing:border-box}
body{margin:0}
button,input,select,textarea{font:inherit;color:inherit}
button{border:0;background:none;cursor:pointer}
button:disabled{cursor:default;opacity:.55}
h1,h2,h3,h4,p{margin:0}
.zx-hr{container:hr / inline-size;height:100vh;--surface:#fff}
.zx-hr[data-dark=true]{color-scheme:dark;--surface:#20242c}

`
const styles=await Promise.all(['engine','tags','tag-library','tag-atlas','analysis-demo','task-console','result-library','tag-gallery'].map(name=>readFile('src/'+name+'.css','utf8')))
const content=client.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')
const icon=(await readFile('src/brand.png')).toString('base64')
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<link rel="icon" href="data:image/png;base64,${icon}"><title>智询 · 人力知识库</title><style>${style}\n${styles.join('\n')}</style></head>
<body><div class="zx-hr" id="workbench"></div><script>${content}</script></body></html>`
await mkdir(dest,{recursive:true})
const path=join(dest,'人力知识库.html')
await writeFile(path,html,'utf8')
// Old offline bookmarks should follow the new file, including the data-source tab.
await writeFile(join(dest,'AI分析引擎.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>智询 · 人力知识库</title><script>location.replace("人力知识库.html"+location.hash)</script><a href="人力知识库.html">打开人力知识库</a></html>','utf8')
for(const file of ['语料管理.html','数据源管理.html'])
  await writeFile(join(dest,file),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>智询 · 语料管理</title><meta http-equiv="refresh" content="0; url=人力知识库.html#sources"><a href="人力知识库.html#sources">打开语料管理</a></html>','utf8')
console.log(path, Buffer.byteLength(html),'bytes')
