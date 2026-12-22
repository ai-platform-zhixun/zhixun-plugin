import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFile} from 'node:fs/promises'
import {nativePicker} from './native-picker.mjs'
import {requireKw} from './dev-paths.mjs'

const Zip=requireKw('jszip')
const kinds=['柱','条','折线','面积','饼','散点','雷达','环','组合']
const tags=['bar','bar','line','area','pie','scatter','radar','doughnut','bar']
export async function verifyChartTypes({page,frame,grid,title,click,out}){
  if(process.argv.includes('--chart-limit')){
    const insert=async(range,notice)=>{
      await grid.evaluate((_,range)=>{
        const sheet=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
        sheet.getRange(range).activate()
      },range)
      await page.waitForTimeout(450)
      const button=frame.locator('.chart-grid button').nth(2)
      if(!await button.isVisible())await frame.getByText('插入',{exact:true}).first().click()
      await button.click()
      if(notice)await frame.getByText(notice).first().waitFor({state:'attached',timeout:4000})
      console.log('Range',range,notice??'accepted')
    }
    await grid.evaluate(()=>{
      const sheet=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      sheet.setRowCount(1001)
      sheet.getRange('A1:B1000').setValues([['批次','已完成培训'],...Array.from({length:999},(_,i)=>['批'+(i+1),i+1])])
    })
    await insert('D1:E4',/至少含一列数值/)
    await insert('A1:G286',/超过 2000 个单元格/)
    await insert('A1:A1001',/最多选择 1000 格/)
    await insert('A1:B1000')
    await page.waitForTimeout(1200)
    const name='limits-'+Date.now()+'.xlsx'
    const path=join(out,name)
    await Promise.all([click('另存为'),nativePicker(path)])
    await title.filter({hasText:name}).waitFor({timeout:60000})
    const archive=await Zip.loadAsync(await readFile(path))
    const charts=archive.file(/^xl\/charts\/chart\d+\.xml$/)
    assert.equal(charts.length,1)
    const xml=await charts[0].async('string')
    assert.ok(xml.includes('$B$2:$B$1000')&&xml.includes('<c:v>999</c:v>'))
    console.log('PASS 2000 cells, last point, 2002 rejected, empty rejected',name)
    return
  }
  const blocks=kinds.map((_,i)=>{
    const time=[2,3,8].includes(i)
    const rows=Array.from({length:5},(_,n)=>[
      i===5?10+n*3:time?'第'+(n+1)+'周':['材料','联络','培训','复核','归档'][n],(n+1)*3+i+1,
      i===8?0.4+n/10:18-n*2])
    const head=[i===5?'参训人数':time?'周次':'准备事项',i===5?'练习时长（分钟）':'完成（件）',i===8?'到课率':'待办（件）']
    return [head,...rows].map(row=>[4,5,7].includes(i)?row.slice(0,2):row)
  })
  await grid.evaluate((_,blocks)=>{
    const sheet=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
    blocks.forEach((rows,i)=>sheet.getRange(i*24,0,rows.length,rows[0].length).setValues(rows))
  },blocks)
  for(const [i,rows] of blocks.entries()){
    await grid.evaluate((_,[i,n])=>{
      const sh=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      sh.getRange(i*24,0,6,n).activate()
    },[i,rows[0].length])
    await page.waitForTimeout(350)
    const buttons=frame.locator('.chart-grid button')
    if(!await buttons.first().isVisible())await frame.getByText('插入',{exact:true}).first().click()
    await buttons.first().waitFor({timeout:5000})
    assert.equal(await buttons.count(),kinds.length)
    const button=buttons.nth(i)
    console.log('Insert',i,await button.getAttribute('aria-label'))
    await button.click({timeout:5500})
    await page.waitForTimeout(600)
  }
  const name='charts-'+Date.now()+'.xlsx'
  const path=join(out,name)
  await Promise.all([click('另存为'),nativePicker(path)])
  await title.filter({hasText:name}).waitFor({timeout:60000})
  const archive=await Zip.loadAsync(await readFile(path))
  const charts=archive.file(/^xl\/charts\/chart\d+\.xml$/)
  console.log('Saved chart matrix',name,charts.length)
  assert.equal(charts.length,9)
  for(const [i,chart] of charts.entries()){
    const xml=await chart.async('string')
    assert.ok(xml.includes('<c:'+tags[i]+'Chart>'),kinds[i])
    if(i===0||i===1)assert.ok(xml.includes('barDir val="'+(i?'bar':'col')+'"'))
    if(i===8)assert.ok(xml.includes('<c:lineChart>'))
    assert.ok(xml.includes('$B$'+(i*24+2)+':$B$'+(i*24+6)),kinds[i])
    assert.ok(xml.includes('<c:v>'+(4+i)+'</c:v>'),kinds[i])
  }
  await click('新建')
  await title.filter({hasText:name}).waitFor({state:'hidden'})
  await click('最近工作簿')
  await page.locator('dialog .zx-file').filter({hasText:name}).click()
  await title.filter({hasText:name}).waitFor()
  await grid.waitFor()
  console.log('PASS manual chart matrix reopened',name)
}
