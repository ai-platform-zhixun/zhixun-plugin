import {fileURLToPath} from 'node:url'
const files=JSON.stringify(fileURLToPath(new URL('../src/web/word-files.ts',import.meta.url)).replaceAll('\\','/'))

export function withWordFiles(file,source,replace){
  if(file.endsWith('/apps/docs/src/renderer/App.tsx')){
    const open='  const openFile = useCallback(\n    () =>\n      runGuardedCandidate('
    source=replace(source,open,open.replace('runGuardedCandidate(', "zxWordFile('open') ?? runGuardedCandidate("))
    const save='(saveAs: boolean, auto = false) => saveImpl(fileCtxRef.current, saveAs, auto)'
    source=replace(source,save,"(saveAs: boolean, auto = false) => (saveAs && !auto ? zxWordFile('save-as') : undefined) ?? saveImpl(fileCtxRef.current, saveAs, auto)")
  }else if(file.endsWith('/apps/docs/src/renderer/components/ribbon-tabs.tsx')){
    source=replace(source,'const picked = await window.desktop.pickImage()', "const picked = await (zxWordFile('image') ?? window.desktop.pickImage())")
  }else return source
  return 'import {zxWordFile} from '+files+'\n'+source
}
