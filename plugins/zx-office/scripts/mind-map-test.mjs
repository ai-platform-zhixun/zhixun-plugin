import {requireKw} from './dev-paths.mjs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFile,copyFile} from 'node:fs/promises'
import {nativePicker} from './native-picker.mjs'

const Zip=requireKw('jszip')
export async function verifyMindMap({page,frame,editor,click,file,out,recent}){
  const composer=frame.locator('.ai-dock textarea:visible').first()
  await composer.evaluate(()=>{
    const listeners=new Set()
    Object.assign(window.desktop,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStream({requestId,messages}){
        const emit=chunk=>listeners.forEach(fn=>fn({requestId,...chunk}))
        if(messages.at(-1).role==='tool')emit({type:'delta',text:'思维导图已生成。'})
        else emit({type:'tool-call',toolCall:{name:'generate_mindmap',id:crypto.randomUUID(),input:{
          root:{label:'项目实施计划',children:['需求梳理','交付计划','质量管理','运营反馈'].map((label,block)=>({
            label,block,children:['明确责任人','确认关键时间节点','完成内部评审并归档','跟进问题及处理结果'].map(label=>({label}))
          }))}
        }}})
        emit({type:'done'})
      }
    })
  })
  await composer.fill('请根据文件生成思维导图。')
  await composer.press('Enter')
  const card=frame.locator('.zx-map')
  const button=name=>card.getByRole('button',{name,exact:true})
  try{
    await card.waitFor({timeout:9500})
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached'})
    await card.screenshot({path:join(out,'map-card.png')})
    await button('放大与编辑').click()
    const dialog=card.getByRole('dialog')
    const zoom=card.locator('[title="原始大小"]')
    const before=parseInt(await zoom.innerText())
    await button('放大').click()
    assert.ok(parseInt(await zoom.innerText())>before)
    await button('适应窗口').click()
    const input=card.getByLabel('节点文字',{exact:true})
    await button('需求梳理').click()
    await input.fill('范围 & 需求')
    await button('应用').click()
    await button('添加子节点').click()
    await input.fill('核对交付范围')
    await input.press('Enter')
    await button('核对交付范围').waitFor()
    await button('删除分支').click()
    assert.equal(await button('核对交付范围').count(),0)
    await button('撤销').click()
    await button('核对交付范围').waitFor()
    const cdp=await page.context().newCDPSession(page)
    try{
      for(const [theme,width] of [['dark',1024],['light',1440]]){
        await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:false})
        await page.emulateMedia({colorScheme:theme})
        await page.waitForTimeout(350)
        assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
        await dialog.screenshot({path:join(out,'map-'+theme+'.png')})
      }
    }finally{await cdp.send('Emulation.clearDeviceMetricsOverride');await cdp.detach()}
    console.log('PASS zoom, edit, add, remove, undo, dark and light')
    await button('范围 & 需求').click()
    await button('折叠分支').click()
    assert.equal(await button('核对交付范围').count(),0)
    if(!process.argv.includes('--no-dialog')){
      for(const ext of ['xmind','mm','svg','png']){
        const destination=join(out,'map-'+Date.now()+'.'+ext)
        await card.getByLabel('文件格式').selectOption(ext)
        await Promise.all([button('另存为').click(),nativePicker(destination)])
        await card.getByText('已保存 .'+ext+' 文件。').waitFor()
        const bytes=await readFile(destination)
        if(ext==='xmind'){
          const zip=await Zip.loadAsync(bytes,{checkCRC32:true})
          const [sheet]=JSON.parse(await zip.file('content.json').async('string'))
          assert.equal(sheet.rootTopic.children.attached[0].children.attached.at(-1).title,'核对交付范围')
        }else if(ext==='png')assert.equal(bytes.subarray(1,4).toString(),'PNG')
        else assert.match(bytes.toString(),/范围 &amp; 需求[\s\S]*核对交付范围/)
        console.log('PASS saved',destination)
      }
    }
    await button('插入文档').click()
    // In the packaged Chromium build PNG encoding can span several idle periods.
    // Stop immediately on a completed failure, without racing a long export.
    await dialog.locator('button:disabled').filter({hasText:'插入文档'}).waitFor({state:'hidden',timeout:45000})
    assert.equal(await dialog.isVisible(),false,await card.locator('[role=status]').first().innerText())
    await page.getByText('未保存',{exact:true}).waitFor()
    await click('保存')
    await page.getByText('已保存',{exact:true}).first().waitFor()
    const zip=await Zip.loadAsync(await readFile(file))
    const media=zip.file(/^word\/media\/.*\.png$/i)
    assert.ok(media.length>=2)
    const doc=await zip.file('word/document.xml').async('string')
    const widths=Array.from(doc.matchAll(/<wp:extent cx="(\d+)"/g),m=>Math.round(Number(m[1])/9525))
    for(const entry of media){
      const png=await entry.async('nodebuffer')
      const width=png.readUInt32BE(16),height=png.readUInt32BE(20)
      console.log('DOCX',entry.name,width,height,widths)
      assert.ok(width>0&&width<=1680&&height<=2208&&widths.includes(width/3))
    }
    await copyFile(file,join(out,'map-inserted.docx'))
    await click('文档首页')
    await recent.click()
    await editor.locator('img').first().waitFor()
    await editor.locator('img').first().screenshot({path:join(out,'map-reopen.png')})
    console.log('PASS saved and reopened DOCX with',media.length,'high-resolution parts')
  }catch(error){
    console.log('Map state',(await frame.locator('.ai-dock').innerText()).slice(-400))
    throw error
  }
}
