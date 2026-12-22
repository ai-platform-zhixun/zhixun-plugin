import test from 'node:test'
import assert from 'node:assert/strict'
import {appendTables,compareTables,chooseSources,verifyFormulas} from '../src/sheet-sources.ts'
import {createMergeSkill} from '../src/sheet-source-tools.ts'
import {sheetAuthority} from '../src/sheet-authority.ts'

function table(name,rows){
  return {name:'每日考勤',fileName:name,rowCount:rows.length,columnCount:rows[0].length,merges:[],
    matrix:Object.fromEntries(rows.map((row,i)=>[i,Object.fromEntries(row.map((v,j)=>[j,{v}]))]))}
}
const a=table('A.xlsx',[['工号','日期','分钟'],['001','周一',20],['001','周二',40],['002','周二',0]])
const b=table('B.xlsx',[['日期','工号','分钟'],['周一','001',21],['周二','001',40],['周二','001',40],['周二',2,0],['周三','',0]])
test('only explicit sheet import can grant attachment writes',()=>{
  for(const text of ['比对已经合并的附件','请比对附件，不要合并','只核对附件并给出合并建议','检查合并附件的差异','怎么合并附件？']){
    assert.equal(sheetAuthority(text).kind,'read',text)
  }
  for(const text of ['请合并这两份附件，分别导入为工作表。','请合并附件到当前工作簿','按表头把五份考勤附件合并到一张新表','将附件按行追加到一个新工作表，不要改原表']){
    assert.equal(sheetAuthority(text).kind,'merge',text)
  }
  assert.notEqual(sheetAuthority('合并单元格 A1:B1').kind,'merge')
})
test('do not import unexpected, duplicate or missing attachments',()=>{
  const files=[{ext:'xlsx',path:'a',name:'a'},{ext:'xlsx',path:'b',name:'b'},{ext:'txt',path:'c',name:'c'}]
  assert.deepEqual(chooseSources(files,[1,0]).paths,['b','a'])
  assert.deepEqual(chooseSources(files).skipped,['c'])
  for(const indexes of [[1,1],[0,3],[1,-1],[2],[],null,'0'])assert.throws(()=>chooseSources(files,indexes))
})
test('comparison is typed and separates ambiguous composite keys from differences',()=>{
  const before=JSON.stringify([a,b])
  const result=compareTables([a,b],['工号','日期'])
  assert.deepEqual(result.counts,{same:0,missing:1,extra:1,changed:1,duplicate:1,empty:1})
  assert.match(result.message,/B.xlsx.*第 2 行/)
  assert.equal(JSON.stringify([a,b]),before)
  assert.throws(()=>compareTables([a,b],['姓名']))
  assert.throws(()=>compareTables([a,b],[]))
  assert.throws(()=>compareTables([a,b],['工号','工号']))
})
test('append retains duplicates, identifier type and provenance without changing source',()=>{
  const merged=appendTables([a,b])
  assert.equal(merged.rowCount,9)
  assert.deepEqual(Object.values(merged.matrix[4]).map(c=>c.v),['001','周一',21,'B.xlsx','每日考勤',2])
  assert.equal(merged.matrix[7][2].v,0)
  assert.equal(merged.matrix[7][0].v,2)
  assert.equal(b.matrix[1][0].v,'周一')
  for(const headers of [['工号','工号'],['','分钟'],['工号','姓名'],['来源文件']]){
    assert.throws(()=>appendTables([a,table('bad',[headers])]))
  }
})
test('untrusted caches must be replaced by local calculation or rejected with location',async()=>{
  const cell={row:1,column:2,formula:'=B2*60',value:60}
  const calculate=async()=>({cells:[{sheetId:'x',row:1,column:2,number:480,isFormula:true,formatted:'480'}]})
  const values=await verifyFormulas('s',{id:'x',name:'工时'},[cell],calculate)
  assert.equal(values.get(cell),480)
  for(const calc of [async()=>({cells:[]}),async()=>({cells:[{...cell,sheetId:'x',isError:true,isFormula:true}]}),async()=>{throw Error('offline')}]){
    await assert.rejects(verifyFormulas('s',{id:'x',name:'工时'},[cell],calc),/工时!C2/)
  }
  await assert.rejects(verifyFormulas('s',{id:'x',name:'工时'},[{...cell,formula:"='[A.xlsx]原表'!C1"}],calculate),/工时!C2/)
})

test('source tools reject arbitrary paths, report skipped material and expose actual partial writes',async()=>{
  const calls=[]
  const skill=createMergeSkill({
    getAttachments:()=>[{ext:'xlsx',name:'A.xlsx',path:'a'},{ext:'txt',name:'说明.txt',path:'b'}],
    async run(paths,keys){
      calls.push({paths,keys})
      return {importedSheets:1,partial:true,message:'导入中断，已完成 1 张。'}
    },
  })
  const invoke=input=>skill.executeTool({name:'merge_attached_workbooks',input})
  for(const input of [{paths:['c']},{indexes:[9]},{keys:['工号']},{indexes:[0,0]}]){
    assert.equal((await invoke(input)).mutated,false)
  }
  assert.equal(calls.length,0)
  const result=await invoke({})
  assert.deepEqual(calls,[{paths:['a'],keys:null}])
  assert.equal(result.isError,true)
  assert.equal(result.mutated,true)
  assert.match(result.zxSourceReceipt,/跳过非表格材料：说明.txt/)
})

test('full counts are independent of the number of examples shown',()=>{
  const rows=Array.from({length:101},(_,i)=>[String(i),'原值'])
  const header=['工号','内容']
  const {message,counts}=compareTables([table('甲',[header,...rows]),table('乙',[header,...rows.map(([id])=>[id,'新值'])])],['工号'])
  assert.equal(counts.changed,101)
  assert.equal(message.split('不一致：').length-1,10)
  assert.doesNotMatch(message,/原值|新值/)
})

test('a formula in a second calculation batch requires its own verified result',async()=>{
  const cells=Array.from({length:201},(_,row)=>({row,column:26,formula:'=1',value:77}))
  const requests=[]
  const recalc=async({reads})=>{
    requests.push(reads.length)
    return {cells:reads.map(({sheetId,range})=>({sheetId,row:range.startRow,column:26,isFormula:range.startRow!==200,number:1}))}
  }
  await assert.rejects(verifyFormulas('local',{id:'s',name:'工时'},cells,recalc),/工时!AA201/)
  assert.deepEqual(requests,[200,1])
})
