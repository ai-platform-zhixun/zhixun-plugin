import {requireKw} from './dev-paths.mjs'
import {goHome,fileAction} from './office-actions.mjs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {nativePicker} from './native-picker.mjs'

const zip=requireKw('jszip')

export async function verifySlides({page,app,out,engine,live}){
  const review=process.argv.includes('--review-edits')
  const frame=page.frameLocator('.zx-slides-frame')
  const bar=page.locator('.zx-slides')
  const title=bar.locator('.zx-book-title')
  const click=fileAction(page)
  const name='slides-'+Date.now()+'.pptx'
  const target=join(out,name)
  if(app)await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  const notes=frame.locator('.notes-pane textarea')
  try{
    await title.filter({hasText:'1 / 1'}).waitFor({timeout:30000})
    await frame.locator('.ai-panel-title').filter({hasText:'智询'}).waitFor()
    await notes.waitFor()
    console.log('PASS native Slides, isolated editor and assistant')
    if(app)for(const [scheme,width] of [['dark',1024],['light',1410]]){
      await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,810),width)
      await page.emulateMedia({colorScheme:scheme})
      await page.waitForTimeout(450)
      assert.ok(await bar.locator('footer').evaluate(el=>el.scrollWidth<=el.clientWidth))
      await page.screenshot({path:join(out,'slides-'+scheme+'.png'),clip:{x:0,y:0,width:Math.min(width,1080),height:410},scale:'css'})
    }
    await notes.fill('ZX-MANUAL-01')
    await notes.blur()
    await title.getByText('未保存').waitFor()
    await click('新建')
    await page.getByRole('dialog',{name:'保存当前修改？'}).getByText('取消',{exact:true}).click()
    assert.equal(await notes.inputValue(),'ZX-MANUAL-01')
    await frame.locator('.thumb').first().click()
    await page.keyboard.press('Control+m')
    await title.filter({hasText:'2 / 2'}).waitFor()
    console.log('PASS notes, dirty guard and second slide')
    await Promise.all([click('另存为'),nativePicker(target)])
    const saved=bar.getByRole('status').filter({hasText:'已保存'})
    await saved.waitFor()
    await title.filter({hasText:name}).waitFor()
    console.log('PASS save as',name)
    if(process.argv.includes('--disk'))return (await import('./disk-test.mjs')).verifyDisk(page,target)
    const original=await readFile(target)
    const prompt='保留前两页和备注，直接用 generate_deck 追加且仅追加一页，insert_mode 为 append。标题必须为“交付复盘”，正文写“完成验收，转入试运行”。白底深蓝标题，纯文字，不用图片，不联网，不需提问或确认。'
    const composer=frame.locator('.ai-dock textarea:visible').first()
    if(live&&review)await composer.evaluate(()=>{
      let appeared=false
      const observer=new MutationObserver(()=>{
        if(document.querySelector('[data-testid="page-draft-thumb"]')&&document.querySelector('[data-testid="page-draft"]')){
          appeared=true
          observer.disconnect()
        }
      })
      observer.observe(document.body,{subtree:true,childList:true})
      window.endDraftObservation=()=>{observer.disconnect();return appeared}
    })
    if(!live)await composer.evaluate((_,forceReview)=>{
      const listeners=new Set()
      const end=window.slidesApi.endHistoryBatch
      Object.assign(window.slidesApi,{
        async endHistoryBatch(){
          const id=await end()
          if(id!=null)window.zxSnapshot=id
          return id
        },
        onAiStream(callback){listeners.add(callback);return ()=>listeners.delete(callback)},
        async aiStream({requestId,tools,messages}){
          const emit=chunk=>{for(const listener of listeners)listener({requestId,...chunk})}
          if(window.zxEdit){
            const target=window.zxEdit
            window.zxEdit=null
            const ops=[{op:'setText',target,paragraphs:[{runs:[{text:'验收完成'}]}]}]
            emit({type:'tool-call',toolCall:{name:'apply_ops',id:crypto.randomUUID(),input:{ops}}})
            emit({type:'done'})
            return
          }
          if(window.zxHold){
            window.zxRelease=()=>{emit({type:'delta',text:'核对完毕'});emit({type:'done'})}
            return
          }
          if(!tools?.length){
            const line=(text,y,sizePt)=>({type:'text',x:90,y,w:1040,h:120,paragraphs:[{runs:[{text,sizePt,color:'#163655'}]}]})
            // A clean geometry audit skips the model. Force an overlap only in the guard test.
            const page={background:'#FFFFFF',elements:[line('交付复盘',120,42),line('完成验收，转入试运行',forceReview?165:300,26)]}
            const json=JSON.stringify(page)
            const cut=json.indexOf('},{')+2
            emit({type:'delta',text:json.slice(0,cut)})
            // Pause only the first preview for the screenshot. A layout retry is a separate request.
            if(!window.zxDraftContinue)await new Promise(resolve=>{window.zxDraftContinue=resolve})
            emit({type:'delta',text:json.slice(cut)})
          }else if(messages.some(message=>message.role==='tool')){
            emit({type:'delta',text:'已追加复盘页。'})
          }else{
            // Exercise the review-stage guard with a spurious second generation call.
            if(!tools.some(tool=>tool.name==='generate_deck'))window.zxReviewProbe=true
            const pages=[{title:'交付复盘',brief:'完成验收，转入试运行',layout:'typography',image_queries:[]}]
            emit({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'generate_deck',input:{insert_mode:'append',style:'白底深蓝标题',core_hook:'交付',pages}}})
          }
          emit({type:'done'})
        }
      })
    },review)
    await composer.fill(prompt)
    await composer.press('Enter')
    await frame.locator('.ai-msg-user').last().waitFor()
    if(!live){
      await frame.locator('[data-testid="page-draft"]').waitFor({timeout:12000})
      await frame.locator('[data-testid="page-draft-thumb"]').waitFor({timeout:3000})
      assert.deepEqual(await readFile(target),original)
      await frame.locator('[data-testid="page-draft"]').screenshot({path:join(out,'slides-canvas-draft.png'),scale:'css'})
      await composer.evaluate(()=>window.zxDraftContinue())
      await frame.locator('[data-testid="page-draft"]').waitFor({state:'hidden'})
      console.log('PASS streamed page and thumbnail before commit')
    }
    assert.doesNotMatch(await frame.locator('body').innerText(),/Genspark AI/)
    await title.filter({hasText:'3 / 3'}).waitFor({timeout:live?180000:18000})
    await title.locator('[data-zx-writing]').waitFor({state:'hidden',timeout:100000})
    if(!live)assert.equal(await composer.evaluate(()=>!!window.zxReviewProbe),review)
    if(live&&review){
      const shown=await composer.evaluate(()=>window.endDraftObservation())
      assert.equal(await frame.locator('[data-testid="page-draft"],[data-testid="page-draft-thumb"]').count(),0)
      console.log(shown?'PASS live interim canvas and thumbnail appeared then cleared':'No intermediate page observed during this response')
    }
    await title.getByText('未保存').waitFor()
    assert.deepEqual(await readFile(target),original)
    console.log('PASS appended page with unchanged original',live?'智询默认模型':'simulated')
    if(review){
      const edits=frame.locator('.zx-edit-details').last()
      await edits.locator('summary').click({timeout:8000})
      if(live)await edits.screenshot({path:join(out,'slides-edit-details.png'),scale:'css'})
      await frame.locator('.thumb').first().click()
      await edits.getByRole('button',{name:/第 3 页 · 新增页/}).click()
      await title.filter({hasText:'3 / 3'}).waitFor()
      const undo=frame.locator('.ai-rollback-btn').last()
      await undo.waitFor({state:'attached',timeout:5000})
      console.log('PASS slide delta and page navigation')
      if(!live){
        await composer.evaluate(()=>{window.zxHold=true})
        await composer.fill('核对选中内容')
        await composer.press('Enter')
        await frame.locator('.host-busy-frame').waitFor({timeout:5000})
        await composer.evaluate(async()=>{
          for(let i=0;i<100&&!window.zxRelease;i++)await new Promise(resolve=>setTimeout(resolve,30))
          window.zxRelease()
        })
        await frame.locator('.host-busy-frame').waitFor({state:'hidden'})
        await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
        console.log('PASS selected shape marker cleared after completion')
      }
      await frame.locator('.thumb').first().click()
      await notes.fill('HUMAN-AFTER-AI')
      await notes.blur()
      await frame.locator('.zx-edit-caution').first().waitFor({timeout:5000})
      assert.equal(await undo.count(),0)
      if(!live){
        const id=await composer.evaluate(()=>window.zxSnapshot)
        assert.ok(Number.isInteger(id))
        assert.equal(await composer.evaluate((_,id)=>window.slidesApi.aiSnapshotRestore(id),id),null)
      }
      assert.equal(await notes.inputValue(),'HUMAN-AFTER-AI')
      await notes.fill('ZX-MANUAL-01')
      await notes.blur()
      await frame.locator('.thumb').nth(2).click()
      console.log('PASS cross-page manual note invalidates rollback',live?'UI':'UI and engine')
      if(!live){
        await composer.evaluate(async()=>{
          window.zxHold=false
          const api=window.slidesApi
          const node=(await api.getRenderSlides())[2].nodes.find(n=>!n.decoration&&n.text?.lines?.length)
          window.zxEdit={slide:2,el:node.durableId??node.sourceId}
          const apply=api.applyTxn
          api.applyTxn=async input=>{
            for(let i=0;i<40&&!document.querySelector('.host-busy-frame');i++)await new Promise(resolve=>setTimeout(resolve,25))
            window.zxMarked=document.querySelector('.host-busy-label')?.textContent
            return apply(input)
          }
        })
        await composer.fill('修改第三页标题')
        await composer.press('Enter')
        await undo.waitFor({state:'attached',timeout:8000})
        await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
        assert.equal(await composer.evaluate(()=>window.zxMarked),'智询正在修改')
        await edits.locator('summary').click()
        const change=edits.locator('li').filter({hasText:'验收完成'})
        assert.equal(await change.locator('del').innerText({timeout:4000}),'交付复盘')
        await frame.locator('.thumb').first().click()
        await change.getByRole('button').click()
        await title.filter({hasText:'3 / 3'}).waitFor()
        await undo.click({timeout:5000})
        await undo.waitFor({state:'detached'})
        const restored=await composer.evaluate(async()=>{
          const slide=(await window.slidesApi.getRenderSlides())[2]
          return slide.nodes.flatMap(n=>n.text?.lines??[]).flatMap(line=>line.runs.map(r=>r.text)).join('')
        })
        assert.match(restored,/交付复盘/)
        assert.doesNotMatch(restored,/验收完成/)
        console.log('PASS apply_ops target, object delta, navigation and valid rollback')
      }
    }
    await click('保存')
    await saved.waitFor()
    const archive=await zip.loadAsync(await readFile(target))
    const theme=async owner=>{
      const rels=await archive.file('ppt/'+owner+'s/_rels/'+owner+'1.xml.rels').async('string')
      const path=rels.match(/Target="\.\.\/(theme\/theme\d+\.xml)"/)?.[1]
      assert.ok(path&&archive.file('ppt/'+path))
      return path
    }
    assert.notEqual(await theme('slideMaster'),await theme('notesMaster'))
    const pages=archive.file(/^ppt\/slides\/slide\d+\.xml$/)
    assert.equal(pages.length,3)
    const xml=(await Promise.all(pages.map(file=>file.async('string')))).join('')
    assert.match(xml,/<a:t[^>]*>交付复盘/)
    assert.match(xml,/试运行/)
    await click('新建')
    await title.filter({hasText:'1 / 1'}).waitFor()
    assert.equal(await frame.locator('.ai-msg-user').count(),0)
    await goHome(page)
    await page.locator('.zx-docs .zx-file').filter({hasText:name}).click()
    await title.filter({hasText:'1 / 3'}).waitFor()
    await frame.locator('.ai-msg-user').filter({hasText:'交付复盘'}).first().waitFor()
    assert.equal(await notes.inputValue(),'ZX-MANUAL-01')
    const finalBytes=await readFile(target)
    await click('新建')
    await title.filter({hasText:'1 / 1'}).waitFor()
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(target)])
    await title.filter({hasText:'1 / 3'}).waitFor()
    await frame.locator('.ai-msg-user').filter({hasText:'交付复盘'}).first().waitFor()
    assert.deepEqual(await readFile(target),finalBytes)
    console.log('PASS native open dialog, history and original preserved')
    await frame.locator('.thumb').nth(2).click()
    await title.filter({hasText:'3 / 3'}).waitFor()
    console.log('PASS saved editable XML, reopened recent deck, notes and isolated chat',name)
    if(review){
      await click('新建')
      await title.filter({hasText:'1 / 1'}).waitFor()
      await goHome(page)
      const dir=join(engine,'slides-autosave')
      const draft=join(dir,createHash('sha1').update(target).digest('hex').slice(0,16)+'.pptx')
      await mkdir(dir,{recursive:true})
      const note=archive.file('ppt/notesSlides/notesSlide1.xml')
      const text=await note.async('string')
      assert.match(text,/ZX-MANUAL-01/)
      archive.file(note.name,text.replace('ZX-MANUAL-01','ZX-RECOVERED'))
      const bytes=await archive.generateAsync({type:'nodebuffer'})
      await writeFile(draft,bytes,{flag:'wx'})
      const recent=page.locator('.zx-docs .zx-file').filter({hasText:name})
      const dialog=page.getByRole('dialog',{name:'发现未保存的文档'})
      await recent.click()
      await dialog.waitFor({timeout:6500})
      if(live)await dialog.screenshot({path:join(out,'slides-recovery.png'),scale:'css'})
      await page.keyboard.press('Escape')
      await page.locator('.zx-create:enabled').waitFor()
      assert.deepEqual(await readFile(draft),bytes)
      assert.deepEqual(await readFile(target),finalBytes)
      await recent.click()
      await dialog.getByRole('button',{name:'放弃草稿'}).click()
      assert.ok(bytes.equals(await readFile(draft)))
      await page.getByRole('button',{name:'确认放弃'}).click()
      await title.filter({hasText:'1 / 3'}).waitFor()
      await assert.rejects(readFile(draft),{code:'ENOENT'})
      assert.equal(await notes.inputValue(),'ZX-MANUAL-01')
      await click('新建')
      await title.filter({hasText:'1 / 1'}).waitFor()
      await goHome(page)
      await writeFile(draft,bytes,{flag:'wx'})
      await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(target)])
      await dialog.getByRole('button',{name:'恢复草稿'}).click()
      await title.getByText('未保存').waitFor({timeout:5000})
      assert.equal(await notes.inputValue(),'ZX-RECOVERED')
      assert.deepEqual(await readFile(target),finalBytes)
      await notes.fill('ZX-MANUAL-01')
      await notes.blur()
      await click('保存')
      await saved.waitFor()
      await frame.locator('.thumb').nth(2).click()
      console.log('PASS workbench PPT recovery, Escape, confirmed discard, picker restore and manual save')
    }
  }catch(err){
    console.log('Slides', (await bar.innerText()).slice(-220),(await frame.locator('body').innerText({timeout:1500}).catch(()=>'')).slice(-360))
    throw err
  }
}
