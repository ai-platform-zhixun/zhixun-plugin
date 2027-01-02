// Univer expands a two-dimensional array to every coordinate, including
// empty patches that remove live formulas. Its sparse overload takes absolute
// addresses. Never submit a pinned cell, even as an empty object.
export function viewportValues<T>(rows:T[][],top:number,left:number,pinned?:ReadonlySet<string>){
  if(!pinned?.size)return rows
  const sparse:Record<number,Record<number,T>>={}
  rows.forEach((row,i)=>{
    const r=top+i
    row.forEach((cell,j)=>{
      const c=left+j
      if(!pinned.has(r+':'+c))(sparse[r]??={})[c]=cell
    })
  })
  return sparse
}

export function plainFlow(leads:ReadonlyMap<Element,number>,header?:(page:number)=>readonly unknown[]){
  if(!header)return true
  if(header(0).length)return false
  for(const page of leads.values())if(header(page).length)return false
  return true
}

const activating=new WeakMap<object,Promise<void>>()

// The first save can beat the deferred viewport initializer. A second call to
// activateFormulaClosure returns immediately when the first is still pending.
export function ensureClosure(state:object,start:()=>Promise<void>){
  const pending=activating.get(state)
  if(pending)return pending
  const task=Promise.resolve().then(start).finally(()=>activating.delete(state))
  activating.set(state,task)
  return task
}
type WindowBounds={startRow:number,endRow:number,startColumn:number,endColumn:number}

// The loader adds 80 rows and 8 columns. Keep a smaller safety margin so
// moving by one row does not evict and re-install the whole buffered range.
export function canReuseWindow(loaded:WindowBounds,view:WindowBounds,rows:number,cols:number){
  return loaded.startRow<=Math.max(0,view.startRow-16) && loaded.endRow>=Math.min(rows-1,view.endRow+16)
    && loaded.startColumn<=Math.max(0,view.startColumn-2) && loaded.endColumn>=Math.min(cols-1,view.endColumn+2)
}

type ImportHold={
  lastChunkAt:number
  inProgress:boolean
  timer:unknown
  schedule:((delay?:number)=>void)|null
}

// Only the initial closure has a known end. Allow the controller's 100 ms
// debounce to register dirty cells. A new chunk restores normal streaming.
export async function finishImport(hold?:ImportHold){
  if(!hold?.lastChunkAt||hold.inProgress||!hold.schedule)return
  const last=hold.lastChunkAt
  const wait=150-(Date.now()-last)
  if(wait>0)await new Promise(resolve=>setTimeout(resolve,Math.min(wait,150)))
  if(hold.inProgress||hold.lastChunkAt!==last)return
  hold.lastChunkAt=0
  if(hold.timer!==null)hold.schedule(0)
}
