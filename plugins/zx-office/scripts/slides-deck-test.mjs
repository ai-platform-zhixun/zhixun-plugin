import {requireKw} from './dev-paths.mjs'
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {bookSample,measureBookSample} from './slides-long-fixture.mjs'
import {join} from 'node:path'
import {nativePicker} from './native-picker.mjs'
import {fileAction,goHome} from './office-actions.mjs'

const zip=requireKw('jszip')
const brief='请从空白文稿直接制作一份完整的 4 页中文 PPT《青禾书店会员日复盘》，给店长开会用。以下是虚构的测试数据。到店 320 人，购买 128 人，购买转化率 40%，新会员 36 人。下月由店长负责试行预约取书。请自行规划大纲，包含封面、数据、发现与下一步行动。只使用上述事实和可编辑文字、图形。白底墨绿，重点数字醒目。不联网、不用图片，不需要提问或确认。'

/** Runs against the packaged editor and the host model. Only UI actions drive generation. */
export async function verifyCompleteDeck({page,out}){
  await mkdir(out,{recursive:true})
  const frame=page.frameLocator('.zx-slides-frame')
  const bar=page.locator('.zx-slides')
  const title=bar.locator('.zx-book-title')
  const status=frame.locator('.zx-slide-activity')
  const cards=frame.locator('.deck-progress-card')
  const click=fileAction(page)
  const name='slides-'+Date.now()+'.pptx'
  const target=join(out,name)
  const capture=async (locator,step)=>{
    const clip=await locator.boundingBox({timeout:2500})
    const view=page.viewportSize()??await page.evaluate(()=>({width:innerWidth,height:innerHeight}))
    if(!clip||clip.x>=view.width||clip.y>=view.height||clip.x+clip.width<=0||clip.y+clip.height<=0)return
    const x=Math.max(0,clip.x),y=Math.max(0,clip.y)
    const visible={x,y,width:Math.min(view.width,clip.x+clip.width)-x,height:Math.min(view.height,clip.y+clip.height)-y}
    await page.screenshot({clip:visible,path:join(out,name+'-'+step+'.png'),scale:'css',timeout:5000})
      .catch(()=>console.warn('Skipped unavailable screenshot',step))
  }
  await title.filter({hasText:'1 / 1'}).waitFor({timeout:30000})
  assert.equal(await frame.locator('.ai-msg-user').count(),0)
  const composer=frame.locator('.ai-dock textarea:visible').first()
  const group=process.argv.includes('--group')
  const count=Number(process.argv.find(arg=>arg.startsWith('--pages='))?.slice(8)??4)
  const sample=count===4?null:bookSample(count)
  if(sample)assert.ok(group,'Long report tests use the default group template')
  const mode=process.argv.find(s=>s.startsWith('--mode='))?.slice(7)||'auto'
  if(group){
    const choice=frame.getByRole('combobox',{name:'PPT 生成风格'})
    assert.equal(await choice.inputValue(),'auto')
    if(mode!=='auto')await choice.selectOption(mode)
    assert.equal(await choice.inputValue(),mode)
    const probe=await composer.evaluate(async()=>{
      const api=window.slidesApi
      const text={type:'text',x:80,y:80,w:800,h:86,paragraphs:[{runs:[{text:'验收环境检查',sizePt:26,bold:true,color:'#123B60'}]}]}
      const result=await api.localGeneratePage({specJson:JSON.stringify({background:'#FFFFFF',elements:[text]})})
      return result.ok&&result.marker?'ok':result.error
    })
    assert.equal(probe,'ok')
    console.log('PASS packaged native page and KnowWork validation. Probe discarded before model run.')
    await composer.evaluate(()=>{
      const api=window.slidesApi
      const generate=api.localGeneratePage.bind(api)
      const evidence=window.reportEvidence={templates:[],pages:[]}
      api.localGeneratePage=async request=>{
        const result=await generate(request)
        if(request.zxTemplate)evidence.templates.push(Boolean(result.ok&&result.layout))
        else evidence.pages.push(result.ok?'ok':result.error)
        return result
      }
    })
  }
  const automatic=process.argv.includes('--auto-skills')
  if(automatic)assert.ok(group&&!process.argv.includes('--skills'),'Run without manually attached skills')
  await composer.fill(sample?.prompt??(group?brief.replace('白底墨绿，','').replace('、不用图片',''):brief))
  if(automatic)assert.equal(await frame.locator('.zx-skill-hint').count(),0)
  const timeline=[]
  const stream=process.argv.includes('--stream')
  if(stream)await composer.evaluate(el=>{
    const root=el.closest('.ai-dock')
    const last=new WeakMap()
    const stats={appends:0,counterVisible:false}
    const observer=new MutationObserver(()=>{
      if(/已收到\s*\d+\s*次更新/.test(root.querySelector('.zx-slide-activity')?.textContent??''))stats.counterVisible=true
      for(const node of root.querySelectorAll('.zx-slide-draft .ai-md')){
        const text=node.textContent
        const previous=last.get(node)
        if(previous&&text!==previous&&text.startsWith(previous))stats.appends++
        last.set(node,text)
      }
    })
    observer.observe(root,{subtree:true,characterData:true,childList:true})
    window.finishSlideProbe=()=>{observer.disconnect();return stats}
  })
  const trace=process.argv.includes('--canvas-trace')?
    await (await import('./slides-canvas-evidence.mjs')).observeCanvas(page,bar,composer,target):undefined
  await trace?.(true)
  const start=Date.now()
  const seconds=()=>Math.round((Date.now()-start)/1000)
  await composer.press('Enter')
  await status.or(frame.locator('.ai-stop-btn')).first().waitFor({timeout:90000})
  console.log('Started real model in blank PPT',name)
  const screenshots=new Set()
  let previous='',printed=-20
  while(await frame.locator('.ai-stop-btn').isVisible()||await status.isVisible()||await title.locator('[data-zx-writing]').isVisible()){
    assert.ok(seconds()<3600,'Acceptance exceeded 60 minutes')
    if(await frame.locator('.ai-clarify-chip').isVisible())throw Error('Brief was complete but model asked for clarification')
    const current=(await status.allInnerTexts()).join(' ').replaceAll('\n',' ')
    const phase=(await status.locator('[role=status]').allInnerTexts()).join(' ')
    if(stream&&!screenshots.has('actions')&&await status.locator('.zx-slide-detail summary').count()){
      assert.equal(await status.locator('.zx-slide-draft').count(),0)
      await capture(status,'actions')
      screenshots.add('actions')
      await status.locator('.zx-slide-detail summary').first().click({timeout:5000})
    }
    if(stream&&!screenshots.has('stream')&&await status.locator('.zx-slide-draft .ai-md').count()){
      screenshots.add('stream')
      await capture(status,'stream')
    }
    if(current&&(previous!==phase||seconds()-printed>=20)){
      console.log(seconds()+'s',current.slice(0,180),await title.innerText())
      timeline.push({ms:Date.now()-start,current})
      previous=phase
      printed=seconds()
    }
    const step=phase.includes('版式')?'layout':phase.includes('规划整份')||phase.includes('大纲')?'outline':phase.includes('事实校验')||phase.includes('制作幻灯片')?'pages':phase.includes('风格')?'style':''
    if(step&&!screenshots.has(step)){
      screenshots.add(step)
      await capture(group?frame.locator('.ai-dock'):status,step)
    }
    await trace?.()
    await page.waitForTimeout(550)
  }
  await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
  const deck=(await cards.allInnerTexts()).join(' ')
  const elapsedMs=Date.now()-start
  await trace?.(true)
  const evidence=group?await composer.evaluate(()=>window.reportEvidence):{}
  if(group)await writeFile(target+'.timing.json',JSON.stringify(evidence))
  console.log('Native generation',JSON.stringify(evidence))
  const reply=await frame.locator('.ai-msg-assistant').last().innerText()
  console.log('Reply',reply.slice(0,240))
  console.log('Finished',seconds()+'s',deck.slice(-400),await frame.locator('.ai-msg-error').allInnerTexts())
  assert.equal(await frame.locator('.ai-msg-error').count(),0)
  if(stream){
    const stats=await composer.evaluate(()=>window.finishSlideProbe())
    console.log('Live slide stream',JSON.stringify(stats))
    assert.ok(stats.appends>0&&!stats.counterVisible,'Expected incremental assistant text without transport counters')
    const record=cards.last().locator('.zx-slide-record').first()
    if(await record.evaluate(el=>el.open))await record.locator('summary').click()
    await record.locator('summary').click()
    await cards.last().locator('.zx-slide-record[open] .zx-slide-copy').first().waitFor()
    await cards.last().locator('.zx-slide-record[open] summary').first().click()
    await cards.last().getByText('已写入 '+count+' 页',{exact:true}).first().waitFor()
  }
  assert.ok(await cards.count()>0,'No generation card')
  await title.filter({hasText:' / '+count}).waitFor({timeout:5000})
  await title.getByText('未保存').waitFor()
  await Promise.all([click('另存为'),nativePicker(target)])
  await bar.getByRole('status').filter({hasText:'已保存'}).waitFor()
  await title.filter({hasText:name}).waitFor()
  console.log('PASS native save as',target)
  await capture(cards.last(),'result')
  if(group)await capture(frame.locator('.ai-dock'),'completed')
  const original=await readFile(target)
  const archive=await zip.loadAsync(original)
  const pages=archive.file(/^ppt\/slides\/slide\d+\.xml$/)
  assert.equal(pages.length,count)
  const ordered=Array.from({length:count},(_,i)=>archive.file('ppt/slides/slide'+(i+1)+'.xml'))
  const texts=[]
  for(const file of ordered){
    const xml=await file.async('string')
    const text=Array.from(xml.matchAll(/<a:t(?:\s[^>]*)?>([^<]+)<\/a:t>/g),m=>m[1]).join(' ')
    assert.ok(text.trim().length>4,file.name+' missing editable content')
    texts.push(text)
    console.log(file.name,text.slice(0,240))
  }
  const all=texts.join('').replace(/\s/g,'').replaceAll('％','%')
  if(group){
    if(mode==='standard'||(mode==='auto'&&sample))assert.deepEqual(evidence.templates,[true])
    assert.ok(evidence.pages.filter(result=>result==='ok').length>=count,'Missing native pages')
    assert.doesNotMatch(all,/Slot\d+|汇报主题|小标题|说明关键进展|人工智能工作落实方案/)
  }
  if(sample){
    const findings=measureBookSample(sample.records,texts)
    console.log('Coverage',JSON.stringify(findings))
    await writeFile(target+'.json',JSON.stringify({name,count,mode,elapsedMs,timeline,reply,deck,sample,texts,findings,...evidence},null,2))
  }else for(const keyword of ['青禾','320','128','40%','36','预约取书','店长'])assert.ok(all.includes(keyword),'Missing '+keyword)
  await click('新建')
  await title.filter({hasText:'1 / 1'}).waitFor()
  await goHome(page)
  await page.locator('.zx-docs .zx-file').filter({hasText:name}).click()
  await title.filter({hasText:'1 / '+count}).waitFor()
  await frame.locator('.ai-msg-user').filter({hasText:'青禾书店'}).first().waitFor()
  assert.deepEqual(await readFile(target),original)
  console.log('PASS full deck',count,'editable pages, recent reopen and conversation')
  if(sample&&automatic){
    const used=reply.match(/自动使用 ([^。\n]+)/)?.[1].split('、')??[]
    assert.ok(new Set(used).size>=2,'Expected multiple automatic skills in real model run')
    console.log('PASS automatic skills',used.join('、'))
  }
  if(automatic&&process.argv.includes('--route-cases'))await verifyRouting(page,target)
}

// Exercise the same authenticated host operation without changing the accepted presentation.
async function verifyRouting(page,target){
  const cases=[
    ['docs','检查这份请示的主送机关和行文依据，并润色歧义句，保留原意。',['公文校核','审阅修改']],
    ['sheets','找出订单号重复或为空的行，并检查合计公式有没有漏掉最后一行。',['数据核对','公式审查']],
    ['slides','什么是购买转化率？用一句话解释，不编辑文稿。',[]],
    ['slides','不要使用技能。把第一页的标题改为春季交流会。',[]],
    ['slides','把运营材料整理成集团内部汇报，规划各页版式。',[],['集团汇报选版']]
  ]
  const results=[]
  for(const [kind,query,expected,hidden=[]] of cases){
    const start=Date.now()
    const used=await page.evaluate(async args=>{
      const response=await fetch('api/zx-office',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({op:'officeRoute',origin:location.origin,...args}),signal:AbortSignal.timeout(16000)})
      if(!response.ok)throw Error('Office route HTTP '+response.status)
      return (await response.json()).value.map(s=>s.name)
    },{kind,query,hidden})
    const passed=used.every(name=>!hidden.includes(name))&&
      used.length===expected.length&&expected.every(name=>used.includes(name))
    const result={kind,query,hidden,expected,used,passed,ms:Date.now()-start}
    console.log('Route',JSON.stringify(result))
    results.push(result)
  }
  await writeFile(target+'.routes.json',JSON.stringify(results,null,2))
  assert.ok(results.every(r=>r.passed),'Routing evaluation mismatch')
}
