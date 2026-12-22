import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {requireKw} from './dev-paths.mjs'
import {version} from './version.mjs'

export async function measureHome(frame,scheme){
  await frame.waitForSelector('.zx-open:enabled')
  return frame.locator('.zx-start').evaluate(async(el,scheme)=>{
    await document.fonts.ready
    const root=el.getBoundingClientRect()
    const controls=Array.from(el.querySelectorAll('button,input,.zx-empty')).filter(item=>item.getClientRects().length)
    return {scheme,viewport:innerWidth,width:root.width,height:root.height,controls:controls.map(item=>{
      const style=getComputedStyle(item)
      const {x,y,width,height}=item.getBoundingClientRect()
      return {label:item.getAttribute('aria-label')||item.placeholder||item.innerText,
        text:item.innerText,disabled:!!item.disabled,current:item.getAttribute('aria-current'),
        color:style.color,background:style.backgroundColor,size:style.fontSize,
        position:[x-root.x,y-root.y,width,height]}
    })}
  },scheme)
}

export function compareHome(actual,expected){
  assert.ok(actual.controls.length>=14,'未找到完整的首页控件')
  const semantics=row=>row.controls.map(({position,...fields})=>fields)
  assert.deepEqual(semantics(actual),semantics(expected))
  assert.equal(actual.viewport,expected.viewport)
  assert.equal(actual.width,expected.width)
  assert.equal(actual.height,expected.height)
  const errors=actual.controls.flatMap(({position,label},index)=>position.map((v,i)=>{
    const delta=Math.abs(v-expected.controls[index].position[i])
    assert.ok(delta<=2,label+' 坐标或尺寸偏差 '+delta+'px')
    return delta
  }))
  return Math.max(...errors)
}

export async function compareDesktop(page,baseline,out){
  const rows=JSON.parse(await readFile(baseline,'utf8'))
  assert.deepEqual(rows.map(row=>row.scheme),['dark','light'])
  for(const row of rows){
    await page.setViewportSize({width:row.viewport,height:Math.round(row.height)})
    await page.locator('.zx-office').evaluate((el,width)=>{el.parentElement.style.width=width+'px'},row.width)
    await page.emulateMedia({colorScheme:row.scheme})
    await page.waitForSelector('.zx-open:enabled')
    const path=platform=>join(out,'office-dual-runtime',version+'-'+platform+'-home-'+row.scheme+'.png')
    const screenshot=await page.locator('.zx-start').screenshot({path:path('desktop')})
    const home=await measureHome(page,row.scheme)
    const delta=compareHome(home,row)
    const {PNG}=requireKw('pngjs')
    const desktop=PNG.sync.read(screenshot),web=PNG.sync.read(await readFile(path('web')))
    assert.deepEqual([desktop.width,desktop.height],[web.width,web.height])
    let different=0
    for(let i=0;i<web.data.length;i+=4)if(desktop.data.readUInt32LE(i)!==web.data.readUInt32LE(i))different++
    console.log('Home differing pixels',row.scheme,different,'of',web.width*web.height)
    console.log('PASS home comparison',row.scheme,row.width,home.controls.length,'max delta',delta)
  }
}
