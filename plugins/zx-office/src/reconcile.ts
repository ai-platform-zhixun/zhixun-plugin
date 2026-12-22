import {prepare,resultTable,type Scalar,type Table} from './sheet-sources.ts'

type Entry={
  bank:boolean; bill:Scalar; serial:Scalar; amount:Scalar; cents:number|null
  file:string; sheet:string; row:number; error:string
}
type Bucket={period:string;currency:string;groups:Map<string,Entry[]>}

function money(value:Scalar){
  if(typeof value!=='number'&&typeof value!=='string')return null
  const parts=String(value).trim().match(/^([+-]?)(\d+)(?:\.(\d{1,2}))?$/)
  if(!parts)return null
  const cents=Number(parts[2]+(parts[3]??'').padEnd(2,'0'))
  return Number.isSafeInteger(cents)&&cents<1e15?(parts[1]==='-'?-cents:cents):null
}
function add(a:number,b:number){
  const n=a+b
  if(!Number.isSafeInteger(n)||Math.abs(n)>=1e15)throw Error('金额超出可精确核对的范围，请分批处理。')
  return n
}
function key(v:Scalar){
  return typeof v==='string'&&v.trim()||typeof v==='number'&&Number.isSafeInteger(v)?JSON.stringify(v):null
}
function increase(m:Map<string,number>,k:string){m.set(k,(m.get(k)??0)+1)}
const format=(n:number)=>(n/100).toFixed(2)
const fieldNames=['账单号','流水号','原金额','来源文件','来源工作表','来源行号']

export function reconcile(tables:Table[],report=true){
  const buckets=new Map<string,Bucket>()
  const serials=new Map<string,number>()
  const roles=new Set<boolean>()
  for(const table of tables){
    const {header,sources:[source]}=prepare([table])
    const bank=header.includes('流水号')
    const index=(names:string[],optional=false)=>{
      const positions=header.flatMap((name,i)=>names.includes(name)?[i]:[])
      if(positions.length>1||(!positions.length&&!optional))
        throw Error(source.where+' 请核对唯一的“'+names[0]+'”列。')
      return positions[0]??-1
    }
    const billCol=index(['账单号','单据号','应收单号'])
    const serialCol=header.indexOf('流水号')
    const amountCol=index(bank?['交易金额','收款金额','发生额','金额','交易金额（元）']:['应收金额','应收金额（元）','应收款'])
    const periodCol=index(['期间','账期','月份'])
    const currencyCol=index(['币种','货币'])
    const unitCol=index(['金额单位','单位'],true)
    if(!source.rows.length)throw Error(source.where+' 没有明细。')
    roles.add(bank)
    for(const row of source.rows){
      const value=(i:number)=>table.matrix[row][i]?.v??null
      const period=value(periodCol),currency=value(currencyCol)
      const at=source.where+' 第 '+(row+1)+' 行'
      if(typeof period!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))
        throw Error(at+' 请明确期间，格式为 YYYY-MM。')
      if(typeof currency!=='string'||!['人民币','CNY','USD','EUR','HKD','GBP'].includes(currency)||
        unitCol>=0&&value(unitCol)!=='元')throw Error(at+' 币种或金额单位无法确认，请按币种分别提供以元为单位的金额。')
      const id=JSON.stringify([period,currency])
      let bucket=buckets.get(id)
      if(!bucket){bucket={period,currency,groups:new Map()};buckets.set(id,bucket)}
      const bill=value(billCol),serial=value(serialCol),amount=value(amountCol)
      const cents=money(amount)
      const errors=[]
      const billKey=key(bill)
      if(!billKey)errors.push('账单号无效')
      if(cents===null)errors.push('金额缺失或精度异常')
      else if(!bank&&cents<=0)errors.push('应收金额非正')
      if(bank){
        const serialKey=key(serial)
        if(!serialKey)errors.push('流水号无效')
        else increase(serials,serialKey)
      }
      // A missing identifier must not combine unrelated rows into one settlement.
      const groupKey=billKey??'invalid:'+JSON.stringify([table.fileName,table.name,row])
      const group=bucket.groups.get(groupKey)??[]
      group.push({bank,bill,serial,amount,cents,file:table.fileName,sheet:table.name,row:row+1,error:errors.join('、')})
      bucket.groups.set(groupKey,group)
    }
  }
  if(roles.size!==2)throw Error('请同时提供应收台账与包含流水号的银行流水。')
  const matched:Scalar[][]=[],issues:Scalar[][]=[],totals:Scalar[][]=[]
  const lines:string[]=[],examples:string[]=[]
  let exceptionRows=0
  for(const {period,currency,groups} of buckets.values()){
    let due=0,net=0,paid=0,outstanding=0,unallocated=0,invalid=0,exceptions=0
    const similar=new Map<string,number>()
    for(const rows of groups.values()){
      const v=String(rows[0].bill).trim()
      if(/^\d+$/.test(v))increase(similar,v.replace(/^0+(?=\d)/,''))
    }
    for(const rows of groups.values()){
      const ledger=rows.filter(r=>!r.bank),bank=rows.filter(r=>r.bank)
      const reasons=new Set(rows.map(r=>r.error).filter(Boolean))
      if(ledger.length>1)reasons.add('重复账单号')
      if(bank.some(r=>(serials.get(key(r.serial)??'')??0)>1))reasons.add('重复流水号')
      const amount=(sum:number,r:Entry)=>{
        if(r.cents===null){invalid++;return sum}
        return add(sum,r.cents)
      }
      const a=ledger.reduce(amount,0),b=bank.reduce(amount,0)
      if(!ledger.length||!bank.length){
        const normalized=String(rows[0].bill).trim().replace(/^0+(?=\d)/,'')
        if((similar.get(normalized)??0)>1)reasons.add('疑似相近编号，未自动匹配')
        reasons.add(!ledger.length?'无对应应收':'无对应流水')
      }
      if(b<0)reasons.add('退款超过收款')
      // Ambiguous groups stay on their original sides. Never silently deduplicate.
      const accepted=reasons.size?0:Math.min(a,b)
      if(!reasons.size&&a!==b)reasons.add(a>b?'部分收款':'超额收款')
      const left=a-accepted,right=b-accepted
      due=add(due,a);net=add(net,b);paid=add(paid,accepted)
      outstanding=add(outstanding,left);unallocated=add(unallocated,right)
      const reason=[...reasons].join('、')
      if(reason){
        exceptions++
        exceptionRows+=rows.length
        if(examples.length<10)examples.push(reason+' · '+rows[0].file+' · '+rows[0].sheet+' 第 '+rows[0].row+' 行')
      }
      if(report)for(const [i,r] of rows.entries()){
        const data=[period,currency,r.bank?'流水':'应收',r.bill,r.serial,r.amount,r.file,r.sheet,r.row]
        // Per-group amounts appear only once, so column totals remain additive.
        if(accepted)matched.push([...data,i?null:accepted/100])
        if(reason)issues.push([reason,...data,i?null:left/100,i?null:right/100])
      }
    }
    const d1=due-paid-outstanding,d2=net-paid-unallocated
    if(d1||d2)throw Error('两侧加总未通过，未写入结果。')
    const status=invalid?'不完整，未计金额 '+invalid+' 行':exceptions?'金额平衡，有待核项':'金额平衡'
    totals.push([period,currency,due/100,net/100,paid/100,outstanding/100,unallocated/100,d1/100,d2/100,exceptions,invalid,status])
    lines.push(period+' '+currency+' 应收 '+format(due)+'，净收 '+format(net)+'，匹配 '+format(paid)+
      '，未收 '+format(outstanding)+'，未匹配 '+format(unallocated)+'。'+status)
  }
  const fields=['期间','币种','来源侧',...fieldNames]
  const plans=report?[
    resultTable('匹配明细',[...fields,'匹配金额（每组首行）'],matched),
    resultTable('差异清单',['差异原因',...fields,'未收（每组首行）','未匹配（每组首行）'],issues),
    resultTable('双方核平',['期间','币种','应收','净收','匹配','未收','未匹配','应收侧差额','流水侧差额','待核组数','无效金额行数','核对状态'],totals),
  ]:[]
  const summary=lines.slice(0,20)
  if(lines.length>20)summary.push('共 '+lines.length+' 组期间和币种，仅展示前 20 组。')
  const message=[report?'应收对账完成。':'只读对账完成，未改表。',...summary,'待核明细 '+exceptionRows+' 行。按账单号原值匹配，负数冲减，重复及异常组保留原行。',...examples].join('\n')
  return {message,plans}
}
