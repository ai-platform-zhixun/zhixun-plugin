import assert from 'node:assert/strict'
import test from 'node:test'
import {sheetAuthority,permitsSheetBatch} from '../src/sheet-authority.ts'

const before=new Set(['source','other'])
const cell=(sheetId,address)=>({op:'set_cell',sheetId,address,value:6})
const allowed=(text,ops,range='A1:B3')=>permitsSheetBatch(sheetAuthority(text),ops,before,'source',range)

test('no partial batch, off-sheet or oversized write to a named cell',()=>{
  const text='仅把 B2 的数量改为数字 6，保留金额公式。'
  assert.ok(allowed(text,[cell('source','B2')]))
  assert.ok(!allowed(text,[cell('source','B2'),cell('source','B3')]))
  assert.ok(!allowed(text,[cell('other','B2')]))
  assert.ok(!allowed(text,[cell('source','B2')],'D2:D5'))
  assert.ok(!allowed(text,[{op:'set_range',sheetId:'source',start:'B2',values:[[1,2]]}]))
  assert.ok(!allowed(text,[{op:'delete_sheet',sheetId:'source'}]))
})
test('a report can use new sheets but cannot modify a source sheet',()=>{
  const text='不要改动原表，在新工作表汇总数据'
  assert.ok(allowed(text,[{op:'add_sheet',name:'汇总'}]))
  assert.ok(allowed(text,[cell('result','A1')]))
  assert.ok(!allowed(text,[cell('other','A1')]))
  assert.ok(!allowed(text,[{op:'move_range',sheetId:'result',sourceSheetId:'source'}]))
  assert.ok(!allowed(text,[{op:'set_cell',address:'B2'}]))
  assert.ok(!allowed('请勿改动原表，只核对金额',[cell('result','A1')]))
})
test('a selected data block is not permission to rewrite another block',()=>{
  assert.ok(allowed('修改选区中的金额',[cell('source','A2')]))
  assert.ok(!allowed('修改选区中的金额',[cell('source','D2')]))
  assert.ok(!allowed('修改选区中的金额',[cell('other','A2')]))
  assert.ok(!allowed('根据选区生成可编辑的 Excel 图表。',[cell('source','A2')]))
  assert.ok(allowed('根据选区生成可编辑的 Excel 图表。',[{op:'add_chart',sheetId:'source',dataRange:'A1:B3'}]))
})

test('formula instructions constrain outputs without rejecting the requested summary',()=>{
  assert.equal(sheetAuthority('在工作簿中新建一张名为区域汇总的工作表，写入公式。不要写死合计。').kind,'newSheets')
  assert.equal(sheetAuthority('创建图表').kind,'chart')
  for(const question of ['检查修改记录','查看数据是否被删除','帮我检查合并单元格','只核查公式','不允许做任何修改','仅查看，不进行修改','未确认前不要操作','暂时不做修改，建议如何调整','请说明新增工作表的步骤','能创建报表吗？','请看看上周新增员工表']){
    assert.equal(sheetAuthority(question).kind,'read',question)
  }
})

test('prohibitions cover actions and questions even when a chart or report is mentioned',()=>{
  for(const request of ['请不要生成图表','先不要调整格式','不要自动排序','不要做改动，只告诉我公式哪里错了',
    '可以帮我新建汇总表吗','能不能新建汇总表','禁止任何写入，给我修改建议','不要执行修改','请勿清空数据']){
    assert.equal(sheetAuthority(request).kind,'read',request)
  }
  for(const request of ['只改 B2 为 6','仅改 B2 为 6','将 B2 设置为 6']){
    assert.deepEqual(sheetAuthority(request),{kind:'cell',address:'B2'})
  }
})
