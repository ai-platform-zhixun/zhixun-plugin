import {read,utils,type WorkSheet,type WorkBook} from 'zx:sheetjs'
import {assertZipInflatesWithinLimits} from '@genoffice/zip-gate'
import {CellValueType} from '@univerjs/core'
import {recalculate,type LocalSheet} from './sheet-calculation.ts'

const maxBytes=8*1024*1024
const maxFiles=20
const maxCells=100000
const maxChars=2000000
const text=new TextDecoder('utf-8',{fatal:true})
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
type Budget={cells:number;chars:number;formulas:number;area:number;bytes:number}
type Card={name:string;path:string;ext:string;sizeBytes:number}
type Source={card:Card;sha256:string;sheets:ReturnType<typeof table>[];budget:Budget}
const empty=():Budget=>({cells:0,chars:0,formulas:0,area:0,bytes:0})
function check(b:Budget){
  if(b.cells>maxCells||b.chars>maxChars||b.formulas>5000||b.area>2000000||b.bytes>32*1024*1024)
    throw Error('附件总量超限，请分批核对。')
}
function safeFormula(formula:string){
  // The source calculator only needs local arithmetic and aggregation.
  // Reject volatile, external and dynamic references before any evaluation.
  if(formula.length>1024||/[\[\]{}|;\\]/.test(formula))return false
  for(const [,name] of formula.matchAll(/([A-Za-z_.][\w.]*)\s*\(/g)){
    if(!/^(SUM|SUMIF|SUMIFS|COUNT|COUNTA|COUNTIF|COUNTIFS|AVERAGE|MIN|MAX|ABS|ROUND|ROUNDUP|ROUNDDOWN|IF|IFERROR|AND|OR|NOT|INT|MOD|PRODUCT|SUMPRODUCT|VLOOKUP|INDEX|MATCH)$/i.test(name))return false
  }
  return true
}

function table(data:WorkSheet,name:string,index:number,b:Budget){
  if(!data?.['!ref'])throw Error('存在空工作表，请先移除空表。')
  const {r,c}=utils.decode_range(data['!ref']).e
  if(!Number.isSafeInteger(r)||!Number.isSafeInteger(c)||r<0||r>=100000||c<0||c>=1024)
    throw Error('工作表范围过大，请按区域拆分。')
  b.area+=(r+1)*(c+1)
  check(b)
  const sheet:LocalSheet={id:'sheet'+index,name,rowCount:r+1,columnCount:c+1,matrix:{},formulas:[]}
  const {matrix,formulas}=sheet
  let cellCount=0
  for(const address of Object.keys(data)){
    if(address.startsWith('!'))continue
    const cell=data[address]
    const {r:row,c:column}=utils.decode_cell(address)
    if(!/^[A-Z]{1,3}[1-9]\d*$/.test(address)||row>r||column>c)throw Error('单元格地址无效。')
    if(cell.t==='z'&&!cell.f&&!cell.F)continue
    const here=name+'!'+address
    const value=cell.v
    const line=matrix[row]??={}
    if(cell.F||cell.D)throw Error(here+' 的数组公式无法核验。')
    if(cell.f!==undefined){
      if(!cell.f||!safeFormula(cell.f))throw Error(here+' 的公式无法核验，请提供数值副本。')
      formulas.push({row,column,formula:cell.f})
      line[column]={f:'='+cell.f}
      b.formulas++
    }else if(cell.t==='s'&&typeof value==='string'){
      line[column]={v:value,t:CellValueType.STRING}
      b.chars+=value.length
    }else if(cell.t==='n'&&Number.isFinite(value)){
      line[column]={v:value,t:CellValueType.NUMBER}
    }else if(cell.t==='b'&&typeof value==='boolean'){
      line[column]={v:value,t:CellValueType.BOOLEAN}
    }else throw Error(here+' 存在错误或不支持的值。')
    if(cell.z&&cell.z!=='General')line[column].s={n:{pattern:String(cell.z)}}
    cellCount++
    b.cells++
    check(b)
  }
  const merges=(data['!merges']??[]).map(({s,e})=>{
    if(e.r>r||e.c>c||s.r<0||s.c<0||s.r>e.r||s.c>e.c)throw Error('合并区域范围无效。')
    return {startRow:s.r,endRow:e.r,startColumn:s.c,endColumn:e.c}
  })
  return {...sheet,merges,formulaCount:formulas.length,cellCount,columnWidths:[],rowHeights:[]}
}

async function parse(bytes:Uint8Array,ext:string){
  let book:WorkBook
  try{
    if(ext==='xlsx'){
      await assertZipInflatesWithinLimits(bytes,{maxParts:2000,maxPartBytes:8*1024*1024,maxTotalBytes:32*1024*1024})
      book=read(bytes,{type:'array',cellFormula:true,cellNF:true,cellStyles:true,bookVBA:true})
    }else{
      const decoded=text.decode(bytes)
      if(decoded.includes('\0')||/^\s*</.test(decoded))throw Error()
      book=read(decoded,{type:'string',raw:true,FS:ext==='tsv'?'\t':','})
    }
  }catch{throw Error('无法读取表格，请检查文件是否损坏、加密或超限。')}
  if(book.vbaraw||book.Workbook?.WBProps?.date1904||!book.SheetNames.length||book.SheetNames.length>32)
    throw Error('不支持宏、1904 日期系统、空工作簿或超过 32 张的表格。')
  if(book.Workbook?.Sheets?.some(sheet=>sheet.Hidden))throw Error('附件包含隐藏表，请先确认并提供可见数据。')
  return book
}

export class LocalSheets {
  private sources=new Map<string,Source>()
  private target:string
  private version=0
  private pending=false
  constructor(target:string){this.target=target}
  clear(){
    this.version++
    this.pending=false
    this.sources.clear()
  }
  remove(path:string){
    this.sources.delete(path)
    this.version++
    this.pending=false
  }
  async add(files:File[]):Promise<Card[]>{
    if(this.pending)throw Error('正在读取上一批附件，请稍候。')
    if(files.length>maxFiles)throw Error('最多选择 20 份表格。')
    const version=this.version
    const valid=()=>this.version===version
    this.pending=true
    const next=new Map(this.sources)
    const cards:Card[]=[]
    try{
      for(const file of files){
        if(!valid())return []
        const name=file.name,ext=name.split('.').pop()!.toLowerCase()
        if(!/\.(xlsx|csv|tsv)$/i.test(name))throw Error('请选择 XLSX、CSV 或 TSV 文件。')
        if(name.toLowerCase()===this.target.toLowerCase())throw Error('不能添加当前工作簿。')
        if(!file.size||file.size>maxBytes)throw Error('请添加非空且不超过 8 MiB 的表格。')
        const bytes=new Uint8Array(await file.arrayBuffer())
        const sha256=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
        if(Array.from(next.values()).some(item=>item.sha256===sha256))continue
        if(next.size>=maxFiles)throw Error('最多添加 20 份表格，请新建对话或移除附件。')
        const book=await parse(bytes,ext)
        if(!valid())return []
        const budget={...empty(),bytes:file.size}
        const sheets=book.SheetNames.map((key,i)=>table(book.Sheets[key],key,i,budget))
        const total={...budget}
        for(const item of next.values())for(const k of Object.keys(total) as (keyof Budget)[])total[k]+=item.budget[k]
        check(total)
        await recalculate(sheets,valid)
        if(!valid())return []
        const path='local-sheet:'+hex(crypto.getRandomValues(new Uint8Array(16)))
        const card={path,name,ext,sizeBytes:file.size}
        next.set(path,{card,sha256,sheets,budget})
        cards.push(card)
      }
      if(!valid())return []
      this.sources=next
      return cards
    }catch(error){
      if(!valid())return []
      throw error
    }finally{if(valid())this.pending=false}
  }
  private get(path:string){
    const item=this.sources.get(path)
    if(!item)throw Error('附件已失效，请重新选择。')
    return item
  }
  open(paths:string[]){
    if(!paths.length||new Set(paths).size!==paths.length)throw Error('请选择不重复的表格。')
    return paths.map(path=>{
      const item=this.get(path)
      return {name:item.card.name,sha256:item.sha256,local:true,
        sheets:item.sheets.map(local=>({local,name:local.name}))}
    })
  }
  read(path:string,offset:number,length:number){
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<1)throw Error('附件读取范围无效。')
    const item=this.get(path)
    const content=item.sheets.map(s=>{
      const rows=Object.entries(s.matrix).map(([n,line])=>String(+n+1)+'\t'+
        Array.from({length:s.columnCount},(_,i)=>String(line[i]?.v??'')).join('\t'))
      return '# '+s.name+'\n'+rows.join('\n')
    }).join('\n\n')
    return {ok:true,name:item.card.name,totalChars:content.length,offset,text:content.slice(offset,offset+Math.min(length,24000))}
  }
}
