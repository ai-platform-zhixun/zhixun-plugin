import {requireKw} from './dev-paths.mjs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFile} from 'node:fs/promises'
import {nativePicker} from './native-picker.mjs'

const zip=requireKw('jszip')
export async function verifyChart(target,value){
  const archive=await zip.loadAsync(await readFile(target))
  const charts=archive.file(/^xl\/charts\/chart\d+\.xml$/)
  assert.equal(charts.length,1,'Expected one editable Excel chart')
  const source=await charts[0].async('string')
  const values=source.match(/<c:val>[\s\S]*?<\/c:val>/)?.[0]??''
  const cache=[...values.matchAll(/<c:v>([^<]+)<\/c:v>/g)].map(match=>Number(match[1]))
  console.log('Chart XML',values.slice(0,255))
  assert.match(source,/区域成交额/)
  assert.match(source,/barDir val="col"/)
  assert.match(values,/区域汇总.*!\$B\$2:\$B\$3/)
  assert.deepEqual(cache,[value,100])
}

const rows=[
  ['区域','状态','销售额'],
  ['华东','完成',120],
  ['华南','完成',60],
  ['华东','取消',300],
  ['华东','完成',30],
  ['华南','完成',40],
]
const instruction='保留原始数据。在工作簿中新建一张名为区域汇总的工作表，A1:B3 写入区域、成交额两个表头和华东、华南两行。B2、B3 用跨表 SUMIFS 公式，按 A 列区域汇总销售 明细工作表里状态为完成的销售额，范围仅第2至6行。不要写死合计。在汇总表 D2 用 A1:B3 创建标题为区域成交额的原生簇状柱形图。分步执行，先建表，获取真实 sheetId，再填值与公式，最后单独调用 add_chart。不要导出或另存。'
async function installMock(grid){
  await grid.evaluate(()=>{
    const listeners=new Set()
    const wb=()=>window.__genofficeDebug.univerAPI.getActiveWorkbook()
    let step=0
    window.zxResults=[]
    Object.assign(window.desktopApi,{
      onAiStream(l){listeners.add(l);return ()=>listeners.delete(l)},
      async aiStream({requestId,messages}){
        const send=chunk=>{for(const l of listeners)l({requestId,...chunk})}
        const tool=(name,input)=>send({type:'tool-call',toolCall:{name,input,id:crypto.randomUUID()}})
        if(messages.at(-1)?.role==='tool')window.zxResults.push(JSON.stringify(messages.at(-1)))
        const sheetId=wb().getSheetByName('区域汇总')?.getSheetId()
        const propose=operations=>tool('propose_operations',{operations,summary:'汇总已完成的订单'})
        if(step===0)propose([{op:'add_sheet',name:'区域汇总'}])
        if(step===1){
          await new Promise(resolve=>{window.zxContinue=resolve})
          tool('read_cells',{addresses:['C2','C4']})
        }
        if(step===2)propose([
          {op:'set_range',sheetId,start:'A1',values:[['区域','成交额'],['华东',null],['华南',null]]},
          ...[2,3].map(n=>({op:'set_formula',sheetId,address:'B'+n,
            formula:"=SUMIFS('销售 明细'!$C$2:$C$6,'销售 明细'!$A$2:$A$6,A"+n+",'销售 明细'!$B$2:$B$6,\"完成\")"})),
        ])
        if(step===3)propose([{op:'add_chart',sheetId,chartType:'column',dataRange:'A1:B3',anchorCell:'D2',title:'区域成交额'}])
        if(step>=4)send({type:'delta',text:'已处理'})
        step++
        send({type:'done'})
      },
    })
  })
}
async function until(read,predicate,label){
  let data
  for(let i=0;i<65;i++){
    data=await read()
    if(predicate(data))return data
    await new Promise(resolve=>setTimeout(resolve,160))
  }
  throw Error(label+' '+JSON.stringify(data))
}
export async function verifyAnalysis({page,frame,grid,title,click,out,live}){
  const read=()=>grid.evaluate(()=>{
    const wb=window.__genofficeDebug.univerAPI.getActiveWorkbook()
    const src=wb?.getSheetByName('销售 明细')
    const dest=wb?.getSheetByName('区域汇总')
    return {tabs:wb?.getSheets().map(s=>s.getSheetName()),source:src?.getRange('A1:C6').getRawValues(),
      totals:dest?.getRange('A1:B3').getRawValues(),formulas:dest?.getRange('B2:B3').getFormulas()}
  })
  const current=()=>grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook()?.getActiveSheet()?.getSheetName())
  const focus=async name=>{
    const tab=grid.getByText(name,{exact:true}).last()
    if(await current()!==name)await tab.click()
    await until(current,s=>s===name,'Tab switch')
    await page.waitForTimeout(550)
    console.log('Active sheet',name)
    assert.equal(await current(),name)
  }
  const verify=async(value)=>{
    const snapshot=await until(read,s=>Number(s.totals?.[1][1])===value&&Number(s.totals?.[2][1])===100,'Cross-sheet totals')
    assert.deepEqual(snapshot.tabs,['销售 明细','区域汇总'])
    assert.deepEqual(snapshot.source,rows.map((r,i)=>i===1?[r[0],r[1],value-30]:r))
    assert.deepEqual(snapshot.totals.map(row=>row[0]),['区域','华东','华南'])
    for(const [formula] of snapshot.formulas)assert.match(formula,/SUMIFS\(.*'销售 明细'!/i)
    console.log('PASS formulas',JSON.stringify(snapshot.totals),snapshot.formulas[0][0])
  }
  const target=join(out,'analysis-'+Date.now()+'.xlsx')
  const saved=title.filter({hasText:'analysis-'})
  const reopen=async()=>{
    await click('新建')
    await saved.waitFor({state:'hidden'})
    await click('最近工作簿')
    await page.locator('dialog .zx-file').filter({hasText:'analysis-'}).first().click()
    await saved.waitFor()
    await until(read,s=>s.tabs?.includes('销售 明细'),'Source tab')
    await title.locator('strong').filter({hasText:'analysis-'}).waitFor()
    await page.locator('.zx-sheets fieldset:not([disabled])').waitFor()
  }
  await grid.evaluate((_,data)=>{
    const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
    ws.setName('销售 明细')
    ws.getRange('A1:C6').setValues(data)
  },rows)
  await title.getByText('未保存').waitFor()
  await Promise.all([click('另存为'),nativePicker(target)])
  await saved.waitFor()
  await reopen()
  await until(read,s=>s.source?.[1][2]===120,'Input missing')
  await grid.evaluate(()=>{window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1:C6').activate()})
  await title.getByText('销售 明细',{exact:true}).waitFor()
  await title.getByText('A1:C6',{exact:true}).waitFor()
  await title.screenshot({path:join(out,'analysis-scope.png'),scale:'css'})
  if(!live)await installMock(grid)
  const composer=frame.locator('.ai-composer textarea:visible').first()
  await composer.fill(instruction)
  const active=title.getByText('智询处理中')
  const started=live?active.waitFor():null
  await composer.press('Enter')
  if(live)await started
  else{
    await until(()=>grid.evaluate(()=>!!window.zxContinue),Boolean,'New sheet')
    await active.waitFor()
    await focus('区域汇总')
    await grid.evaluate(()=>{window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1:B3').activate()})
    await page.waitForTimeout(350)
    await title.getByText('销售 明细',{exact:true}).waitFor()
    await title.getByText('A1:C6',{exact:true}).waitFor()
    await grid.evaluate(()=>window.zxContinue())
    await until(()=>grid.evaluate(()=>window.zxResults.length),n=>n>=4,'Tool count')
    const result=await grid.evaluate(()=>window.zxResults[1])
    assert.match(result,/C2: 120/)
    assert.match(result,/C4: 300/)
    console.log('PASS frozen source selection and default reads after changing tabs')
  }
  await active.waitFor({state:'hidden',timeout:210000})
  console.log('Analysis response',(await frame.locator('.copilot').first().innerText()).slice(-355))
  if(!live)assert.deepEqual(await grid.evaluate(()=>window.zxResults.filter(r=>r.includes('isError'))),[])
  console.log('Snapshot',JSON.stringify(await read()))
  await verify(150)
  await focus('区域汇总')
  await page.waitForTimeout(1100)
  const shot=async label=>{
    const box=await grid.boundingBox()
    assert.ok(box)
    await page.screenshot({path:join(out,'analysis-'+label+'.png'),clip:{
      x:box.x,y:box.y,width:Math.min(900,box.width),height:Math.min(475,box.height),
    },scale:'css'})
  }
  await shot('created')
  await click('保存')
  await page.locator('.zx-sheets [role=status]').filter({hasText:'已保存'}).waitFor()
  await page.locator('.zx-sheets fieldset:not([disabled])').waitFor()
  await title.getByText('未保存').waitFor({state:'hidden'})
  await verifyChart(target,150)
  await reopen()
  await verify(150)
  await frame.locator('.copilot').getByText(/保留原始数据/).first().waitFor()
  await focus('区域汇总')
  await focus('销售 明细')
  await grid.evaluate(()=>{window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheetByName('销售 明细').getRange('C2').setValue(140)})
  if(!process.argv.includes('--immediate')){
    await verify(170)
    await focus('区域汇总')
    await page.waitForTimeout(900)
    await shot('changed')
  }
  await click('保存')
  await page.locator('.zx-sheets [role=status]').filter({hasText:'已保存'}).waitFor()
  await page.locator('.zx-sheets fieldset:not([disabled])').waitFor()
  await title.getByText('未保存').waitFor({state:'hidden'})
  await verifyChart(target,170)
  await reopen()
  await verify(170)
  await focus('区域汇总')
  await page.waitForTimeout(1100)
  assert.equal(await current(),'区域汇总')
  await shot('reopen')
  console.log('PASS saved analysis',target,(await readFile(target)).length)
}
