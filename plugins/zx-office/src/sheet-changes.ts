type Cell={value:unknown;formula?:string}
type Plan={
  cellChanges:readonly {sheetId:string; address:string; before:Cell; after:Cell}[]
  formatChanges:readonly {sheetId:string; range:string; label:string}[]
  structuralChanges:readonly {op:object;label:string}[]
  sheetRenames:readonly {sheetId:string; before:string; after:string}[]
}
export type SheetChange={sheetId?:string;sheet?:string;address?:string;label:string;before?:string;after?:string}

function display(cell:Cell){
  return cell.formula|| (cell.value==null?'空白':String(cell.value))
}
export function sheetChanges(plan:Plan,getName:(id:string)=>string|undefined):SheetChange[]{
  const names=new Map<string,string>()
  function at(sheetId:string|undefined,address?:string){
    if(!sheetId)return {}
    if(!names.has(sheetId))names.set(sheetId,getName(sheetId)||'')
    return {sheetId,sheet:names.get(sheetId),address}
  }
  const changes:SheetChange[]=[]
  for(const c of plan.cellChanges)changes.push({...at(c.sheetId,c.address),label:c.address,before:display(c.before),after:display(c.after)})
  for(const c of plan.formatChanges)changes.push({...at(c.sheetId,c.range),label:c.label})
  for(const c of plan.structuralChanges){
    const op=c.op as {sheetId?:string;target?:unknown;range?:unknown}
    const range=op.target??op.range
    changes.push({...at(op.sheetId,typeof range==='string'?range:undefined),label:c.label})
  }
  for(const c of plan.sheetRenames)changes.push({...at(c.sheetId),label:'工作表改名',before:c.before,after:c.after})
  return changes
}

/** Draw exact cells or rectangular writes. Never outline the untouched gap between two changes. */
export function sheetMarks(changes:SheetChange[]){
  const marks:{sheet:string;range:string;label:string}[]=[]
  const groups=new Map<string,Set<string>>()
  for(const {sheet,address} of changes){
    if(!sheet||!address||!/^[A-Z]+[1-9]\d*(?::[A-Z]+[1-9]\d*)?$/i.test(address))continue
    if(!groups.has(sheet))groups.set(sheet,new Set())
    groups.get(sheet)!.add(address.toUpperCase())
  }
  const number=(col:string)=>Array.from(col).reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)
  for(const [sheet,addresses] of groups){
    const cells=[...addresses].filter(a=>!a.includes(':')).map(a=>{
      const [,col,row]=/^([A-Z]+)(\d+)$/.exec(a)!
      return {col,row:Number(row),n:number(col)}
    }).sort((a,b)=>a.row-b.row||a.n-b.n)
    const bands=new Map<string,{start:string;end:string;row:number}>()
    const rectangles:Array<{start:string;end:string}>=[]
    for(let i=0;i<cells.length;){
      const first=cells[i]!
      let last=first
      while(++i<cells.length&&cells[i]!.row===first.row&&cells[i]!.n===last.n+1)last=cells[i]!
      const key=first.col+':'+last.col
      const prev=bands.get(key)
      if(prev&&prev.row+1===first.row){
        prev.end=last.col+last.row
        prev.row=last.row
      }else{
        const rect={start:first.col+first.row,end:last.col+last.row,row:first.row}
        bands.set(key,rect)
        rectangles.push(rect)
      }
    }
    const ranges=new Set([...addresses].filter(a=>a.includes(':')))
    for(const {start,end} of rectangles)ranges.add(start===end?start:start+':'+end)
    let shown=0
    for(const range of ranges){
      if(shown===100)break
      const label=ranges.size>100?'共 '+addresses.size+' 个地址，标记前 100 个区域':'智询正在修改'
      marks.push({sheet,range,label:shown++?'':label})
    }
  }
  return marks
}
