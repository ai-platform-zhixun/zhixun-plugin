type Gate={busy:boolean;run:<T>(task:()=>Promise<T>)=>Promise<T>}

// Queue behind the editor's background write. Never save a replacement
// workbook or bypass a second operation that entered the queue meanwhile.
export async function awaitSheetSave(gate:Gate,current:()=>unknown){
  const book=current()
  if(!book)return false
  await gate.run(async()=>undefined)
  return !gate.busy&&current()===book
}
