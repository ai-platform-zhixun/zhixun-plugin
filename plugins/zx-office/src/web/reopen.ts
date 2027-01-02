type LoadOptions={continueChat?:boolean;onInitialRangeLoaded?:()=>void}
type Open<T>=(file:T,options?:LoadOptions)=>Promise<boolean>|void

// GenOffice transfers edits made during a save immediately after the skeleton
// is installed. Wait for the streamed grid *after* that transfer, before
// reporting success or allowing the next edit. A two-phase save supersedes
// its first skeleton, which may never receive a ready notification.
export async function saveWithReopen<T,C extends object,R>(
  context:C & {openLazyWorkbook:Open<T>},save:(port:C & {openLazyWorkbook:Open<T>})=>Promise<R>,opening:(busy:boolean)=>void,
):Promise<R>{
  let latest:Promise<void>|undefined
  const openLazyWorkbook=async(file:T,options?:LoadOptions)=>{
    if(!latest)opening(true)
    let complete!:()=>void
    latest=new Promise<void>(resolve=>{complete=resolve})
    const loaded=await context.openLazyWorkbook(file,{...options,onInitialRangeLoaded(){
      try{options?.onInitialRangeLoaded?.()}finally{complete()}
    }})
    if(loaded===false)complete()
    return loaded
  }
  try{
    const result=await save({...context,openLazyWorkbook})
    if(latest)await latest
    return result
  }finally{
    if(latest)opening(false)
  }
}
