import {join} from 'node:path'
import {kw,requireKw} from './dev-paths.mjs'

// Only the pure parsers used by the desktop file reader. Its index also pulls
// in filesystem loaders and native document converters.
export function slideParser(){
  const {buildSync}=requireKw('esbuild')
  return buildSync({
    absWorkingDir:kw,minify:true,
    stdin:{resolveDir:kw,contents:`
      export {docxToText} from './packages/file-parse/src/docx.ts'
      export {pptxToText} from './packages/file-parse/src/pptx.ts'
      export {assertZipInflatesWithinLimits} from './packages/zip-gate/src/index.ts'
    `},
    alias:{'@genoffice/docx-engine':join(kw,'packages/docx-engine/src/zip-load.ts')},
    bundle:true,write:false,platform:'browser',format:'esm',target:'chrome86'
  }).outputFiles[0].text
}
