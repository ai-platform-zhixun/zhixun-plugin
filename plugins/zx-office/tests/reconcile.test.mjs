import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sheetAuthority,permitsSheetBatch} from '../src/sheet-authority.ts'
import {compareTables} from '../src/sheet-sources.ts'
import {reconcile} from '../src/reconcile.ts'

const fixture=JSON.parse(readFileSync(new URL('./sheets/reconcile.json',import.meta.url)))
function table(name,rows){
  return {fileName:name+'.xlsx',name,rowCount:rows.length,columnCount:rows[0].length,merges:[],
    matrix:Object.fromEntries(rows.map((row,i)=>[i,row.map(v=>({v}))]))}
}
function run(edit=()=>{}){
  const [a,b]=structuredClone(Object.values(fixture))
  edit(a,b)
  return reconcile([table('银行流水',b),table('应收台账',a)])
}
const values=t=>Object.values(t.matrix).slice(1).map(r=>Object.values(r).map(c=>c.v))
test('C: separate text IDs, split receipts, signed refund and unknown bill',()=>{
  const {message,plans}=run()
  assert.match(message,/应收 200.00.*净收 149.00.*匹配 140.00.*未收 60.00.*未匹配 9.00/)
  assert.deepEqual(plans.map(p=>p.name),['匹配明细','差异清单','双方核平'])
  assert.equal(values(plans[0]).length,6)
  assert.ok(plans.every(t=>t.columnWidths.length===1&&t.columnWidths[0].endColumn===t.columnCount-1))
  assert.equal(values(plans[1]).length,2)
  assert.deepEqual(values(plans[2])[0].slice(2,9),[200,149,140,60,9,0,0])
  assert.match(JSON.stringify(values(plans[1])),/银行流水.xlsx/)
  const adjusted=run((a,b)=>{b[2][2]=39.99})
  assert.deepEqual(values(adjusted.plans[2])[0].slice(2,9),[200,148.99,139.99,60.01,9,0,0])
})
test('duplicate or missing values quarantine whole groups, never double-match',()=>{
  const {message,plans}=run((a,b)=>{b.push([...b[1]]);b[3][2]=null})
  assert.match(message,/不完整/)
  assert.equal(values(plans[2])[0][4],0)
  const rows=values(plans[1])
  assert.equal(rows.length,9)
  assert.match(JSON.stringify(rows),/重复流水号/)
  assert.match(JSON.stringify(rows),/金额/)
  assert.equal(values(run(a=>a.push([...a[1]])).plans[2])[0][4],40)
})
test('unknown type, currency and period cannot be coerced into one group',()=>{
  const {plans}=run((a,b)=>{b[1][1]=1;b[2][4]='USD';b[3][3]='2026-08'})
  assert.equal(values(plans[2]).length,3)
  assert.ok(values(plans[2]).every(r=>r[4]===0))
  assert.match(JSON.stringify(values(plans[1])),/疑似/)
  assert.throws(()=>run((a,b)=>{b[0][2]='交易金额（万元）'}))
  assert.throws(()=>run((a,b)=>{b[3][3]='2026-13'}))
  assert.match(run((a,b)=>{b[1][2]='0.001'}).message,/不完整/)
})
test('report grant is scoped and distinct from merge and generic writes',()=>{
  for(const text of ['只读核对应收台账和银行流水','不要生成对账结果表','如何生成差异清单？','仅查看对账结果表']){
    assert.equal(sheetAuthority(text).kind,'read')
  }
  for(const [text,report] of [['请根据附件生成对账结果表','reconcile'],['按工号和日期生成差异清单','difference']]){
    const grant=sheetAuthority(text)
    assert.deepEqual(grant,{kind:'report',report})
    assert.equal(permitsSheetBatch(grant,[{op:'add_sheet'}],new Set(),'a',''),false)
  }
})
test('full exception sheet retains both sides, including blank and duplicate records',()=>{
  const rows=[['工号','金额'],['001',5],['002',4]]
  const {plans}=compareTables([table('甲',rows),table('乙',[rows[0],['001',6],['002',4],['002',4],[null,5]])],['工号'],true)
  assert.equal(values(plans[0]).length,6)
  assert.match(JSON.stringify(values(plans[0])),/金额/)
  assert.match(JSON.stringify(values(plans[0])),/乙.xlsx/)
})

test('overpayment and refund excess both stay visible without distorting the other bill',()=>{
  const {plans}=run((a,b)=>{b[2][2]=45;b[4][2]=-70})
  const [totals]=values(plans[2])
  assert.deepEqual(totals.slice(2,9),[200,94,100,100,-6,0,0])
  const reasons=values(plans[1]).map(r=>r[0])
  assert.ok(reasons.includes('超额收款'))
  assert.ok(reasons.includes('退款超过收款'))
})
test('amounts outside the accepted scope cannot become a clean balance',()=>{
  assert.throws(()=>run(a=>{a[0].push('单位');a[1].push('万元')}),/单位/)
  assert.throws(()=>run((a,b)=>{b[2][4]=''}),/币种/)
  const output=run((a,b)=>{b[1][2]='1,000.00'})
  assert.match(output.message,/不完整/)
  assert.equal(values(output.plans[2])[0][4],40)
})
test('no values or source details are returned as a worksheet for a read-only query',()=>{
  const tables=Object.entries(fixture).map(([name,rows])=>table(name,rows))
  const {plans,message}=reconcile(tables,false)
  assert.deepEqual(plans,[])
  assert.doesNotMatch(message,/合成甲|合成乙|T03/)
  assert.match(message,/未改表/)
})
