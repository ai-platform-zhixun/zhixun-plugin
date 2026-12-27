import {build} from 'esbuild'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'

// Reuse the workbench UI, without a host, DuckDB, network requests or saved session data.
const dest=resolve(process.argv[2]||'release/tag-demo')
const client=await build({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client'
    import {useState} from 'react'
    import {AnalysisDemo} from './src/AnalysisDemo'
    function App(){
      const [session,restart]=useState(0)
      return <AnalysisDemo key={session} reset={()=>restart(v=>v+1)}/>
    }
    const node=document.getElementById('workbench')
    const dark=matchMedia('(prefers-color-scheme:dark)')
    const theme=()=>node.dataset.dark=String(dark.matches)
    theme()
    dark.addEventListener('change',theme)
    createRoot(node).render(<App/>)
  `},
  plugins:[{name:'demo-ratings',setup(builder){
    builder.onLoad({filter:/[/\\]group-performance\.json$/},async({path})=>{
      // Only the two group totals referenced by the existing portrait examples.
      const {complete,excellent}=JSON.parse(await readFile(path,'utf8'))
      assert.ok(Number.isSafeInteger(complete)&&Number.isSafeInteger(excellent)&&complete>=excellent&&excellent>=0)
      return {loader:'json',contents:JSON.stringify({complete,excellent})}
    })
  }}],
  loader:{'.png':'dataurl'},jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},bundle:true,write:false,
  platform:'browser',format:'iife',target:'chrome104',minify:true,metafile:true,legalComments:'inline'
})
const allowed=/^src\/((AnalysisDemo|DemoWizard|DemoAssistant|DemoArt|TagViews|demo-catalog|demo-rules|demo-assistant)\.tsx?|brand\.png|group-performance\.json)$/
for(const file of Object.keys(client.metafile.inputs))if(file.startsWith('src/'))assert.match(file,allowed)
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
const styles=await Promise.all(['engine','tags','tag-library','tag-atlas','analysis-demo'].map(name=>readFile('src/'+name+'.css','utf8')))
const content=client.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>智能人力 · AI 分析引擎</title><style>${style}\n${styles.join('\n')}</style></head>
<body><div class="zx-hr" id="workbench"></div><script>${content}</script></body></html>`
await mkdir(dest,{recursive:true})
const path=join(dest,'AI分析引擎-标签与洞察演示.html')
await writeFile(path,html,'utf8')
console.log(path, Buffer.byteLength(html),'bytes')
