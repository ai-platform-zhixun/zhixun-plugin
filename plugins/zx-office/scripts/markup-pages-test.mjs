import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { observeDesktopMenus } from './context-menu-test.mjs'

// Only the disposable copy made by native-test is edited.
export async function prepareMarkupPages(file, JSZip) {
  const zip = await JSZip.loadAsync(await readFile(file))
  const path = 'word/document.xml'
  const original = await zip.file(path).async('string')
  const deletion = id => '<w:del w:id="'+id+'" w:author="智询" w:date="2026-12-16T01:00:00Z"><w:r><w:delText>旧稿</w:delText></w:r></w:del>'
  const line = '验收人员核对交付清单，确认产品数量和质量，并逐项记录验收结果。'
  const block = text => '<w:p><w:r><w:t>'+text+'</w:t></w:r></w:p>'
  const format = '<w:p><w:r><w:rPr><w:b/><w:rPrChange w:id="4" w:author="人工编辑" w:date="2026-12-16T01:02:00Z"><w:rPr/></w:rPrChange></w:rPr><w:t>核验内容</w:t></w:r></w:p>'
  const pages = '<w:p>'+deletion(1)+'</w:p>' + format +
    Array.from({length:60},(_,i)=>block('第'+(i+1)+'项　'+line)).join('') +
    block(line.repeat(105)) + '<w:p>'+deletion(2)+'</w:p>'
  assert.ok(original.includes('<w:sectPr>'))
  zip.file(path, original.replace('<w:sectPr>',pages+'<w:sectPr>')
    .replace('w:top="1440"','w:top="1620"').replace('w:bottom="1440"','w:bottom="1350"'))
  await writeFile(file, await zip.generateAsync({type:'nodebuffer'}))
}

export async function verifyMarkupPages({app,page,frame,editor,out}) {
  await frame.getByText('视图',{exact:true}).first().click()
  await frame.locator('button[data-tip*="标尺"]').first().click()
  await frame.locator('.ruler').waitFor()
  const checkRuler=()=>editor.evaluate(el=>{
    const ruler=el.closest('.doc-live').querySelector('.ruler').getBoundingClientRect()
    const paper=el.getBoundingClientRect()
    return Math.max(Math.abs(ruler.left-paper.left),Math.abs(ruler.right-paper.right))
  })
  assert.ok(await checkRuler()<=1,'ruler aligned before enabling balloons')
  await frame.getByText('审阅',{exact:true}).first().click()
  await frame.locator('button.rb-big').filter({hasText:/^显示标记$/}).first().click()
  await frame.getByText('在批注框中显示修订',{exact:true}).click()
  await frame.locator('.markup-strip').first().waitFor()
  await frame.locator('.rev-bubble-del').nth(1).waitFor({state:'attached'})
  const failures = []
  for(const [theme,width,zoom] of [['dark',1410,100],['light',1100,70],['dark',1550,150]]) {
    await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,880),width)
    await page.emulateMedia({colorScheme:theme})
    await page.waitForTimeout(850)
    await frame.locator('input.zoom-slider').evaluate((el,z)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(z))
      el.dispatchEvent(new Event('input',{bubbles:true}))
    },zoom)
    await page.waitForTimeout(700)
    assert.equal(await frame.locator('button.zoom-value').innerText(),zoom+'%')
    if(zoom===100) {
      await editor.evaluate(el=>el.closest('.editor-scroll').scrollTo({top:0,left:0,behavior:'instant'}))
      await page.waitForTimeout(400)
      const ruler=await frame.locator('.ruler').boundingBox()
      const image=await app.evaluate(async({BrowserWindow},box)=>{
        const win=BrowserWindow.getAllWindows()[0]
        await win.webContents.capturePage()
        const clip={x:Math.max(0,Math.floor(box.x)-8),y:Math.floor(box.y)-5,width:Math.ceil(box.width)+210,height:355}
        return (await win.webContents.capturePage(clip)).resize({width:1050}).toPNG().toString('base64')
      },ruler)
      await writeFile(join(out,'ruler-balloons.png'),Buffer.from(image,'base64'))
    }
    const result=await editor.evaluate((pm,scale)=>{
      const wrap=pm.closest('.page-wrap')
      const scroller=wrap.closest('.editor-scroll')
      const gaps=Array.from(pm.querySelectorAll('.page-gap:not(.page-gap-carry)'),gap=>{
        const rect=gap.getBoundingClientRect()
        const s=getComputedStyle(gap)
        return {top:rect.top+parseFloat(s.getPropertyValue('--gap-mb'))*scale,
          bottom:rect.bottom-parseFloat(s.getPropertyValue('--gap-mt'))*scale,
          inline:gap.classList.contains('page-gap-inline')}
      }).sort((a,b)=>a.top-b.top)
      const strips=Array.from(wrap.querySelectorAll('.markup-strip'),el=>el.getBoundingClientRect())
      const edges=gaps.map((gap,i)=>[gap.inline?'inline':'block',
        strips[i] ? Math.round((strips[i].bottom-gap.top)*100)/100 : null,
        strips[i+1] ? Math.round((strips[i+1].top-gap.bottom)*100)/100 : null])
      const rect=wrap.getBoundingClientRect()
      const scaleBar=wrap.parentElement.querySelector('.ruler').getBoundingClientRect()
      const paper=pm.getBoundingClientRect()
      const ruler=[scaleBar.left-paper.left,scaleBar.right-paper.right]
      const box=scroller.getBoundingClientRect()
      scroller.scrollLeft=scroller.scrollWidth
      scroller.scrollTop+=(gaps[0].top+gaps[0].bottom-box.top-box.bottom)/2
      return {ruler,dark:!!pm.closest('.page-dark'),edges, pages:strips.length, first:strips[0].top-rect.top,last:strips.at(-1).bottom-rect.bottom}
    },zoom/100)
    console.log(theme,width,zoom,JSON.stringify(result))
    await page.waitForTimeout(350)
    const clip=await page.locator('iframe').boundingBox()
    const image=await app.evaluate(async({BrowserWindow},box)=>{
      const win=BrowserWindow.getAllWindows()[0]
      const area={x:Math.floor(box.x+box.width-640),y:Math.floor(box.y+box.height/2-190),width:620,height:490}
      await win.webContents.capturePage()
      return (await win.webContents.capturePage(area)).resize({width:760}).toPNG().toString('base64')
    },clip)
    await writeFile(join(out,'markup-pages-'+theme+'-'+zoom+'.png'),Buffer.from(image,'base64'))
    const {edges,pages,first,last}=result
    assert.equal(result.dark,theme==='dark')
    if(result.ruler.some(n=>Math.abs(n)>1) || pages!==edges.length+1 || Math.max(Math.abs(first),Math.abs(last))>1 ||
      !['inline','block'].every(kind=>edges.some(([type])=>type===kind)) ||
      !edges.every(([,a,b])=>Math.abs(a)<=1 && Math.abs(b)<=1)) failures.push(result)
  }
  assert.equal(failures.length,0,'Expected ruler and markup strips to match paper edges within 1px')
  console.log('PASS markup paper at block and inline breaks')
  // Keep the Electron compositor and cross-origin frame hit testing active
  // after a resize without taking focus away from the user's desktop.
  const countMenus=await observeDesktopMenus(app)
  await page.waitForTimeout(650)
  const del=frame.locator('.rev-bubble-del').first()
  const fmt=frame.locator('.rev-bubble-fmt').first()
  for(const [bubble,label] of [[del,'删除'],[fmt,'格式修订']]){
    await bubble.evaluate(el=>el.scrollIntoView({block:'center',inline:'center'}))
    await page.waitForTimeout(500)
    const before=await countMenus()
    const target=bubble.locator('.rev-bubble-text')
    const hit=await target.evaluateHandle(el=>{
      const result={received:false,consumed:false}
      el.addEventListener('contextmenu',event=>{
        result.received=true
        setTimeout(()=>{result.consumed=event.defaultPrevented},0)
      },{once:true})
      return result
    })
    await target.click({button:'right'})
    const menu=frame.locator('.ctx-menu')
    await page.waitForTimeout(300)
    const event=await hit.jsonValue()
    await hit.dispose()
    console.log('Balloon',label,event,'menus',await menu.count(),'native',(await countMenus())-before)
    assert.deepEqual(event,{received:true,consumed:true})
    await menu.getByText('接受修订',{exact:true}).waitFor()
    assert.equal(await menu.count(),1)
    assert.equal(await countMenus(),before)
    await page.keyboard.press('Escape')
    await menu.waitFor({state:'detached'})
    console.log('PASS single menu for',label)
    await bubble.focus()
    await page.keyboard.press('Tab')
    await bubble.getByRole('button',{name:'接受'+label}).waitFor({timeout:4000})
    const clip=await bubble.boundingBox()
    const image=await app.evaluate(async({BrowserWindow},box)=>{
      const win=BrowserWindow.getAllWindows()[0]
      await win.webContents.capturePage()
      return (await win.webContents.capturePage({x:Math.floor(box.x-60),y:Math.floor(box.y-8),
        width:Math.ceil(box.width+70),height:Math.ceil(box.height+16)})).toPNG().toString('base64')
    },clip)
    await writeFile(join(out,'bubble-'+label+'.png'),Buffer.from(image,'base64'))
    await bubble.getByRole('button',{name:'拒绝'+label}).click()
    if(label==='删除'){
      await frame.locator('.rev-bubble-del').nth(1).waitFor({state:'detached'})
      assert.equal(await frame.locator('.rev-bubble-del').count(),1)
      assert.match(await editor.innerText(),/旧稿/)
    }else await fmt.waitFor({state:'detached'})
    await editor.focus()
    await page.keyboard.press('Control+z')
    await frame.locator('.rev-bubble-del').nth(1).waitFor({state:'attached'})
    await fmt.waitFor({state:'attached'})
  }
  console.log('PASS single deletion, format, unrelated bubbles and undo')
}
