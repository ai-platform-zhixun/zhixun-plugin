import {fileURLToPath} from 'node:url'
import {slideParser} from './slide-parser.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

const docs='apps/docs/src/renderer/'
// The T01 input checker pins these extracted modules by path and SHA-256.
export const upstreamModulePaths={
  guard:docs+'editor/ai-scope-guard.ts',
  scope:docs+'ai/selection-scope.ts',
  grammar:docs+'ai/grammar.ts',
  marks:docs+'editor/grammar-marks.ts',
  pref:docs+'grammar-pref.ts',
  highlight:docs+'editor/page-highlight.ts',
  synonyms:docs+'ai/synonyms.ts',
  layout:docs+'ai/layout-audit.ts',
  feed:'apps/slides/src/renderer/ai/page-draft.ts',
  spec:'packages/pipelines/src/slides/page-draft.ts'
}

// Load the selected GenOffice modules from the pinned source tree. Their imports
// resolve in the KW runtime, so ProseMirror, TipTap and React keep one identity.
export function upstreamModules(root,kw){
  const modules=upstreamModulePaths
  const files=new Map()
  const ids=new Map()
  for(const [key,path] of Object.entries(modules)){
    const id=join(kw,path).replaceAll('\\','/').replace(/[^/]+$/, 'zx-'+key+'.ts')
    let code=readFileSync(join(root,path),'utf8')
    if(key==='guard')code=code.replace("import { PERM_REGIONS_LOAD } from './perm-regions'","const PERM_REGIONS_LOAD='permRegionsLoad'")
    if(key==='scope')code=code.replace('../editor/ai-scope-guard','zx:guard').replace("t('aiSumScopeBlocked')","'修改超出选区，已阻止'")
    if(key==='grammar'){
      // Clip before serialization, keeping absolute positions for the native findings.
      if(!code.includes('const para = paragraphOf(node, pos)'))throw Error('Grammar traversal changed')
      code=code.replace('grammarParagraphs(doc: PmNode)', 'grammarParagraphs(doc: PmNode,range?:{from:number;to:number})')
        .replace('doc ? grammarParagraphs(doc) : []','doc ? grammarParagraphs(doc,options.range) : []')
        .replace('const para = paragraphOf(node, pos)',`const start=range?Math.max(0,range.from-pos-1):0
      const end=range?Math.min(node.content.size,range.to-pos-1):node.content.size
      if(end<=start)return false
      const para=paragraphOf(range?node.cut(start,end):node,pos+start)`)
    }
    if(key==='marks')code=code.replace('../ai/grammar','zx:grammar').replace('../grammar-pref','zx:pref').replace('./page-highlight','zx:highlight')
    ids.set('zx:'+key,id)
    files.set(id,code)
  }
  ids.set('zx:zip',join(kw,'node_modules/fflate/esm/browser.js').replaceAll('\\','/'))
  const parser='\0zx:slide-parser'
  ids.set('zx:slide-parser',parser)
  const sheetjs=fileURLToPath(new URL('../third-party/sheetjs/',import.meta.url))
  if(JSON.parse(readFileSync(join(sheetjs,'package.json'),'utf8')).version!=='0.20.3')
    throw Error('需要 插件内置的 SheetJS 0.20.3')
  ids.set('zx:sheetjs',join(sheetjs,'xlsx.mjs').replaceAll('\\','/'))
  return {
    resolveId(id,importer){
      // Keep the DSH component module separate from the spreadsheet toolkit.
      // Both resolve the same npm lock entry, preserving the desktop module graph.
      if(id==='clsx'&&importer?.includes('/third-party/dsh/')){
        return join(kw,'node_modules/clsx/dist/clsx.mjs').replaceAll('\\','/')+'?dsh'
      }
      if(importer?.includes('/src/web/sheet-')&&(id.startsWith('@univerjs/')||id==='@genoffice/zip-gate')){
        return this.resolve(id,join(kw,'apps/sheets/src/renderer/App.tsx').replaceAll('\\','/'),{skipSelf:true})
      }
      return ids.get(id)
    },
    load:id=>id===parser?slideParser():files.get(id)
  }
}
