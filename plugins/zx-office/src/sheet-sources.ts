// The runtime owns source sessions. These helpers work on local typed cells only.
export type Scalar=string|number|boolean|null
type Cell={v?:Scalar;f?:string;s?:unknown;t?:number}
export type Table={fileName:string;name:string;rowCount:number;columnCount:number;merges:unknown[];
  matrix:Record<number,Record<number,Cell>>}
type Attachment={name:string;ext:string;path:string}
const allowed=new Set(['xls','xlsx','xlsm','csv','tsv'])
const origin=['来源文件','来源工作表','来源行号']

export function chooseSources(list:readonly Attachment[],indexes?:unknown){
  const selected=indexes===undefined?list.map((_,i)=>i):indexes
  if(!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length)
    throw Error('请选择不重复的表格附件。')
  const paths:string[]=[],skipped:string[]=[]
  for(const index of selected){
    if(!Number.isInteger(index)||index<0||!list[index])throw Error('附件编号无效，请检查本轮附件。')
    const a=list[index]
    if(!allowed.has(a.ext.toLowerCase()))skipped.push(a.name)
    else paths.push(a.path)
  }
  if(!paths.length||paths.length>20||paths.length!==new Set(paths).size)
    throw Error('请选择 1 至 20 份不重复的表格附件。')
  return {paths,skipped}
}

function address(row:number,col:number){
  let letters=''
  for(let i=col+1;i;i=Math.floor((i-1)/26))letters=String.fromCharCode(65+(i-1)%26)+letters
  return letters+(row+1)
}
type SourceCell={row:number;column:number;formula?:string;arrayRef?:string;value?:Scalar}
type Calculation={sheetId:string;row:number;column:number;number?:number;formatted:string;isError?:boolean;isFormula:boolean}
type Read={sheetId:string;range:{startRow:number;endRow:number;startColumn:number;endColumn:number}}
type Calculate=(req:{sessionId:string;edits:never[];reads:Read[]})=>Promise<{cells:Calculation[]}>

// Recalculate in the source session, where its own cross-sheet references still resolve.
// Never fall back to a cached scalar, even if it looks like a valid number.
export async function verifyFormulas(sessionId:string,sheet:{id:string;name:string},cells:SourceCell[],calculate:Calculate){
  const values=new Map<SourceCell,Scalar>()
  const formulas=cells.filter(c=>c.formula!==undefined)
  const fail=(c:SourceCell)=>Error(sheet.name+'!'+address(c.row,c.column)+' 的公式无法核验，请先在 Excel 核对后提供数值副本。')
  for(const c of formulas){
    if(!c.formula||c.arrayRef||/\[[^\]]+\][^!]*!|\|[^!]+!|\b(?:WEBSERVICE|RTD|DDE|STOCKHISTORY|INDIRECT|RAND|RANDBETWEEN|NOW|TODAY)\s*\(/i.test(c.formula))
      throw fail(c)
  }
  for(let start=0;start<formulas.length;start+=200){
    const batch=formulas.slice(start,start+200)
    const reads=batch.map(({row,column})=>({sheetId:sheet.id,range:{
      startRow:row,endRow:row,startColumn:column,endColumn:column}}))
    const result=await calculate({sessionId,edits:[],reads}).catch(()=>{throw fail(batch[0])})
    const lookup=new Map(result.cells.filter(c=>c.sheetId===sheet.id).map(c=>[address(c.row,c.column),c]))
    for(const cell of batch){
      const checked=lookup.get(address(cell.row,cell.column))
      if(!checked?.isFormula||checked.isError||!Number.isFinite(checked.number))throw fail(cell)
      values.set(cell,checked.number!)
    }
  }
  return values
}

function label(t:Table){return t.fileName+' · '+t.name}
const empty=(value:unknown)=>value==null||typeof value==='string'&&!value.trim()
export function prepare(tables:Table[]){
  if(!tables.length)throw Error('没有可处理的数据表。')
  const normalized=tables.map(t=>{
    const where=label(t)
    if(t.merges.length)throw Error(where+' 有合并单元格，请先整理成单行表头的明细表。')
    const headers=Array.from({length:t.columnCount},(_,i)=>{
      const value=t.matrix[0]?.[i]?.v
      if(typeof value!=='string'||!value.trim())throw Error(where+' 首行表头缺失或不是文字。')
      return value.trim()
    })
    if(!headers.length||new Set(headers).size!==headers.length)throw Error(where+' 表头重复或为空。')
    return {t,headers,where}
  })
  const header=normalized[0].headers
  const sources=normalized.map(({t,headers,where})=>{
    const positions=new Map(headers.map((v,i)=>[v,i]))
    if(header.length!==headers.length||header.some(k=>!positions.has(k)))
      throw Error(where+' 与首表字段不一致，请先核对表头。')
    const order=header.map(k=>positions.get(k)!)
    const rows=Object.keys(t.matrix).map(Number).filter(i=>i>0&&Object.values(t.matrix[i]).some(c=>!empty(c.v)))
    return {t,where,order,rows}
  })
  return {header,sources}
}

export function appendTables(tables:Table[]){
  const {header,sources}=prepare(tables)
  if(header.some(k=>origin.includes(k))||header.length+origin.length>16384)
    throw Error('表头与来源列重名或列数超出 Excel 限制。')
  const headers=[...header,...origin]
  const matrix:Table['matrix']={0:Object.fromEntries(headers.map((v,i)=>[i,{v}]))}
  let rowCount=1
  for(const {t,order,rows} of sources){
    for(const row of rows){
      if(rowCount>=1048576)throw Error('合并后行数超出 Excel 限制。')
      const record:Record<number,Cell>={}
      order.forEach((from,to)=>{
        const cell=t.matrix[row][from]
        if(cell)record[to]={...cell}
      })
      record[header.length]={v:t.fileName}
      record[header.length+1]={v:t.name}
      record[header.length+2]={v:row+1}
      matrix[rowCount++]=record
    }
  }
  if(rowCount===1)throw Error('只有表头，没有明细行。')
  return {name:'合并明细',matrix,rowCount,columnCount:headers.length,merges:[],rowHeights:[],columnWidths:[]}
}

export function resultTable(name:string,headers:string[],rows:Scalar[][]){
  if(rows.length>=1048576||headers.length>16384)throw Error('结果超出 Excel 行列限制，请分批处理。')
  const matrix:Table['matrix']={}
  for(const [i,row] of [headers,...rows].entries()){
    const cells:Record<number,Cell>={}
    row.forEach((v,j)=>{cells[j]=typeof v==='string'?{v,t:1}:{v}})
    matrix[i]=cells
  }
  // One range avoids exhausting the editor's bounded undo history on wide reports.
  const columnWidths=[{startColumn:0,endColumn:headers.length-1,width:180}]
  return {name,matrix,rowCount:rows.length+1,columnCount:headers.length,merges:[],rowHeights:[],columnWidths}
}

export function compareTables(tables:Table[],keys:string[],report=false){
  const {header,sources}=prepare(tables)
  if(sources.length<2)throw Error('请提供一张基准表和至少一张待核对表。')
  if(!Array.isArray(keys)||!keys.length||new Set(keys).size!==keys.length||keys.some(k=>!header.includes(k)))
    throw Error('请明确各表共有、能定位同一条记录的列名。')
  type Row={at:string;data:Scalar[];source:Scalar[]}
  const details:Scalar[][]=[]
  const record=(reason:string,rows:Row[])=>{
    if(report)for(const r of rows)details.push([reason,...r.source,...r.data])
  }
  const baseline=new Map<string,Row[]>(),reports=new Map<string,Row[]>()
  const counts={same:0,missing:0,extra:0,changed:0,duplicate:0,empty:0}
  const examples:string[]=[]
  const note=(s:string)=>{if(examples.length<10)examples.push(s)}
  const keyIndexes=keys.map(k=>header.indexOf(k))
  let total=0
  for(const [index,{t,where,order,rows}] of sources.entries()){
    const map=index?reports:baseline
    if(index)total+=rows.length
    for(const row of rows){
      const data=order.map(j=>t.matrix[row][j]?.v??null)
      const id=keyIndexes.map(j=>data[j])
      const at=where+' 第 '+(row+1)+' 行'
      const item={at,data,source:[index?'报送':'基准',t.fileName,t.name,row+1]}
      if(id.some(empty)){counts.empty++;record('键为空',[item]);note('键为空：'+at);continue}
      // JSON preserves leading zeroes, scalar types and separators in composite keys.
      const key=JSON.stringify(id)
      const prior=map.get(key)
      if(prior)prior.push(item)
      else map.set(key,[item])
    }
  }
  for(const key of new Set([...baseline.keys(),...reports.keys()])){
    const left=baseline.get(key)??[],right=reports.get(key)??[]
    if(left.length>1||right.length>1){
      counts.duplicate++
      record('重复键',[...left,...right])
      note('重复：'+[...left.slice(0,2),...right.slice(0,2)].map(x=>x.at).join('、'))
    }else if(!left.length){counts.extra++;record('多报',right);note('多报：'+right[0].at)}
    else if(!right.length){counts.missing++;record('未匹配',left);note('未匹配：'+left[0].at)}
    else{
      const changed=header.filter((_,i)=>left[0].data[i]!==right[0].data[i])
      if(!changed.length){counts.same++;continue}
      counts.changed++
      record('内容不同：'+changed.join('、'),[...left,...right])
      note(changed.slice(0,5).join('、')+' 不一致：'+left[0].at+' / '+right[0].at)
    }
  }
  const message=(report?'核对完成。':'只读核对完成，未改表。')+'以 '+sources[0].where+' 的 '+sources[0].rows.length+' 行为基准，按'+
    keys.join('、')+'核对其余 '+total+' 行。\n一致 '+counts.same+' 项，未匹配 '+counts.missing+' 项，多报 '+
    counts.extra+' 项，内容不同 '+counts.changed+' 项，重复键 '+counts.duplicate+' 组，空键 '+counts.empty+
    ' 行。重复组不作一对一判断，空键不参与匹配。'+(examples.length?'\n定位示例（最多 10 处）\n'+examples.join('\n'):'')
  const plans=report?[resultTable('差异清单',['差异原因','来源侧',...origin,...header],details)]:[]
  return {message,counts,plans}
}
