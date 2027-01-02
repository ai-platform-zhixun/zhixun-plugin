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
