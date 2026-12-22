// Bundled into GenOffice's sheets-main. The host gets keys, never arbitrary open paths.
import { blankXlsxBuffer as zxBlank } from '@genoffice/xlsx-gateway/gateway/csv-import-xlsx'

const zxRecentFile = () => userDataPath('zx-sheets-recent.json')
function zxRecentBooks():string[] {
  const rows=readJson<unknown>(zxRecentFile(),[])
  return Array.isArray(rows)?rows.filter((v):v is string=>typeof v==='string'&&isAbsolute(v)&&/\.xlsx$/i.test(v)).slice(0,50):[]
}
function zxNoteBook(path:string) {
  if(!/\.xlsx$/i.test(path))return
  try {
    const next=[path,...zxRecentBooks().filter(other=>other.toLowerCase()!==path.toLowerCase())]
    writeFileSync(zxRecentFile(),JSON.stringify(next.slice(0,50)))
    zxNote(app.getPath('userData'),path)
  } catch { console.warn('Spreadsheet recent list unavailable') }
}
function zxBooks(){
  const rows=(paths:string[],recovery:boolean)=>paths.map(path=>({
    key:createHash('sha256').update(String(recovery)+path).digest('hex'),
    name:basename(path),folder:dirname(path),path,recovery,
  }))
  return [...rows(pendingUnsavedNewRecoveries(),true),...rows(zxRecentBooks(),false)]
}
async function zxSelectBook(choice:unknown) {
  if(!choice)return undefined
  const item=choice==='new'?null:zxBooks().find(row=>row.key===choice)
  if(choice!=='new'&&!item)return zxResolve(app.getPath('userData'),'sheets',String(choice))
  if(item&&!item.recovery)return item.path
  const docs=app.getPath('documents')
  let suggestion=item?.path??join(docs,'工作簿.xlsx')
  if(!item){
    const pending=pendingUnsavedNewRecoveries()
    for(let i=2;existsSync(suggestion)||pending.includes(suggestion)||sheetsSuggestedPathTaken(suggestion);i++)
      suggestion=join(docs,'工作簿'+i+'.xlsx')
  }
  const dir=join(app.getPath('temp'),'genoffice-imports',randomUUID())
  const backing=join(dir,basename(suggestion))
  await mkdir(dir,{recursive:true})
  try {
    await atomicWriteFile(backing,await zxBlank())
    markSheetsUnsavedNew(backing,suggestion,dir)
    return backing
  }catch(error){
    await rm(dir,{recursive:true,force:true})
    throw error
  }
}
