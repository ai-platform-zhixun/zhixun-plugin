// One writer per mounted editor. A failed or deferred attempt does not
// acknowledge a revision. Keep the native cadence as a backstop for changes
// outside the main document model (headers, theme and section properties).
export function checkpointOnce(){
  let busy=false,last:unknown,at=0
  return async (revision:unknown,write:()=>Promise<boolean>)=>{
    if(busy||revision===last&&performance.now()-at<30000&&at)return
    busy=true
    try{
      if(await write()){last=revision;at=performance.now()}
    }finally{busy=false}
  }
}

type Change={hasValue?:boolean;value?:unknown;formula?:string|null}
type Cell={v?:unknown;f?:string;isError?:boolean}
type Book={
  file:{sheets:readonly {id:string;name:string}[]}
  closure:{status:string;pinned:ReadonlyMap<string,ReadonlyMap<string,Cell>>}
  editJournal:{
    structuralOps:{size:number};bulkConstantFills:{size:number}
    sheets:Record<'added'|'removed'|'renamed',{size:number}>
    cells:ReadonlyMap<string,ReadonlyMap<string,Change>>
  }
}
type Cache={sheetId:string;row:number;column:number;value:unknown}

// The viewport may supply a stale live comparison even after the importer
// settles. Verify simple, direct numeric dependencies against the immutable
// closure plus this save's journal, never against the recycled viewport.
// Other expressions, types and structure changes stay with GenOffice.
const address=String.raw`(?:(?:'((?:[^']|'')+)'|([\p{L}\p{N}_.]+))!)?\$?([a-z]{1,3})\$?([1-9]\d{0,6})`
const arithmetic=new RegExp('^=?'+address+'\\s*([+*/-])\\s*'+address+'$','iu')

export function saveCaches(state:Book,values:Cache[]){
  const {closure,editJournal:journal}=state
  if(closure.status!=='active'||journal.structuralOps.size||journal.bulkConstantFills.size||
     journal.sheets.added.size||journal.sheets.removed.size||journal.sheets.renamed.size)return values
  const names=new Map(state.file.sheets.map(sheet=>[sheet.name.toLowerCase(),sheet.id]))
  const output=new Map(values.map(cell=>[cell.sheetId+'|'+cell.row+':'+cell.column,cell]))
  function input(ref:RegExpExecArray,i:number,local:string){
    const name=ref[i]?.replaceAll("''","'")??ref[i+1]
    const id=name?names.get(name.toLowerCase()):local
    if(!id)return
    let col=0
    for(const letter of ref[i+2].toUpperCase())col=col*26+letter.charCodeAt(0)-64
    const key=(Number(ref[i+3])-1)+':'+(col-1)
    const pinned=closure.pinned.get(id)?.get(key)
    const edit=journal.cells.get(id)?.get(key)
    if(!pinned||edit?.formula||pinned.f||pinned.isError)return
    const v=edit?.hasValue?edit.value:pinned.v
    if(typeof v==='number'&&Number.isFinite(v))return v
  }
  for(const [sheetId,cells] of closure.pinned){
    for(const [key,cell] of cells){
      if(!cell.f||!cell.f.includes('!')||typeof cell.v!=='number'||cell.isError)continue
      const own=journal.cells.get(sheetId)?.get(key)
      if(own?.hasValue||own?.formula!==undefined)continue
      const ref=arithmetic.exec(cell.f.trim())
      if(!ref)continue
      const a=input(ref,1,sheetId),b=input(ref,6,sheetId)
      if(a===undefined||b===undefined)continue
      const value=ref[5]==='+'?a+b:ref[5]==='-'?a-b:ref[5]==='*'?a*b:a/b
      if(!Number.isFinite(value))continue
      const target=sheetId+'|'+key
      if(value===cell.v)output.delete(target)
      else{
        const [row,column]=key.split(':').map(Number)
        output.set(target,{sheetId,row,column,value})
      }
    }
  }
  return Array.from(output.values())
}
