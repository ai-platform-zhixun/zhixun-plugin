type Entry={folder:string;areaId?:string;version?:number;recovery?:boolean}

// A Java file keeps its ID across saves. Names are neither unique nor a
// suitable way to identify another employee's files in a shared browser.
export function fileIdentity(row:Entry & {name:string}){
  return row.areaId?'area:'+row.areaId:(row.folder+'/'+row.name).toLowerCase()
}

export function fileDetail(row:Entry){
  return row.areaId&&row.version&&!row.recovery?row.folder+' · 第 '+row.version+' 版':row.folder
}

export function duplicateNames(rows:readonly {name:string;areaId?:string}[]){
  const seen=new Set<string>(),duplicates=new Set<string>()
  for(const row of rows){
    if(!row.areaId)continue
    const name=row.name.toLowerCase()
    if(seen.has(name))duplicates.add(name)
    seen.add(name)
  }
  return duplicates
}
export function rowDetail(row:Entry & {name:string},duplicates:ReadonlySet<string>){
  const label=fileDetail(row)
  return row.areaId&&duplicates.has(row.name.toLowerCase())?label+' · '+row.areaId.slice(0,8):label
}
