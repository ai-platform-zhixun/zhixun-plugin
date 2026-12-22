import assert from 'node:assert/strict'
import {resolve,join} from 'node:path'
import {nativePicker} from './native-picker.mjs'
import {fileAction} from './office-actions.mjs'

export async function verifyGroup({page,out,app}){
  await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];w.setSkipTaskbar(true);w.setOpacity(0);w.showInactive()})
  const frame=page.frameLocator('.zx-slides-frame')
  const input=frame.locator('.ai-dock textarea:visible').first()
  const title=page.locator('.zx-slides .zx-book-title')
  await title.filter({hasText:'1 / 1'}).waitFor({timeout:30000})
  const picker=frame.getByRole('combobox',{name:'PPT 生成风格'})
  assert.equal(await picker.inputValue(),'auto')
  const reference=process.argv.find(s=>s.startsWith('--reference='))?.slice(12)
  const mode=process.argv.includes('--brand')?'brand':process.argv.includes('--free')?'free':'auto'
  if(reference){
    const file=frame.locator('input[aria-label="选择本地参考模板"]')
    await file.setInputFiles(resolve(reference))
    assert.equal(await picker.inputValue(),'reference')
  }else await picker.selectOption(mode)
  await input.evaluate(()=>{
    const listeners=new Set()
    const api=window.slidesApi
    const generate=api.localGeneratePage.bind(api)
    const land=api.landGeneratedPages.bind(api)
    let next=0
    window.hold={}
    api.landGeneratedPages=async(...args)=>{
      const reply=await land(...args)
      report.landed.push(reply.slides?.length)
      return reply
    }
    const reviews=[]
    window.addEventListener('zx-fact-review',event=>reviews.push(event.detail))
    const report=window.result={reviews,landed:[],templates:[],pages:[],plans:0,requests:0,styles:0}
    Object.assign(api,{
      async localGeneratePage(request){
        const answer=await generate(request)
        if(request.zxTemplate)report.templates.push(Boolean(answer.layout))
        else report.pages.push(answer.ok?'ok':answer.error)
        return answer
      },
      onAiStream(listener){listeners.add(listener);return ()=>listeners.delete(listener)},
      async aiStream({requestId,system,tools,zxSlides}){
        if(!zxSlides)throw Error('Missing slide request flag')
        const emit=c=>{for(const l of listeners)l({...c,requestId})}
        if(tools?.length){
          if(!report.requests++)emit({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'generate_deck',input:{topic:'区域服务会议',approx_pages:4}}})
          else emit({type:'delta',text:'检查完成'})
        }else if(system.includes('你是事实校对员')){
          emit({type:'delta',text:JSON.stringify({issues:report.landed.length?[]:[{page:2,quote:'测试内容',fix:'待核对会议记录'}]})})
        }else if(system.includes('deck visual designer')){
          report.styles++
          emit({type:'delta',text:'白底深蓝色标题'})
        }else if(system.includes('professional deck planner')){
          report.plans++
          const pages=['区域服务会议','经营概述','核对事项','行动安排'].map(title=>({title,brief:'测试内容',layout:'hero_big_number',image_queries:[]}))
          await new Promise(resolve=>{window.hold.start=resolve})
          const json=JSON.stringify({core_hook:'区域服务',pages})
          const pivot=json.indexOf('经营概述')+2
          emit({type:'delta',text:json.slice(0,pivot)})
          await new Promise(resolve=>{window.hold.outline=resolve})
          emit({type:'delta',text:json.slice(pivot)})
        }else if(system.includes('professional slide visual designer')){
          const text={type:'text',x:80,y:80,w:800,h:86,paragraphs:[{runs:[{text:'区域服务会议',sizePt:26,bold:true,color:'#123B60'}]}]}
          const index=++next
          const json=JSON.stringify({background:'#FFFFFF',elements:[text,{...text,y:260}]})
          emit({type:'delta',text:json.slice(0,json.indexOf('},{')+2)})
          if(index<=2)await new Promise(resolve=>{window.hold[index]=resolve})
          emit({type:'delta',text:json.slice(json.indexOf('},{')+2)})
        }else throw Error('Unexpected native generation request')
        emit({type:'done'})
      },
      async aiStreamCancel(){}
    })
  })
  try{
    await input.fill('请从空白文稿直接制作4页PPT《区域服务会议》，用于经营复盘，无需确认。')
    await input.press('Enter')
    const preview=frame.getByTestId('outline-preview')
    await preview.waitFor({timeout:12000})
    await input.evaluate(async()=>{
      const deadline=Date.now()+12000
      while(!window.hold.start&&Date.now()<deadline)await new Promise(r=>setTimeout(r,50))
      if(!window.hold.start)throw Error('Outline did not start')
      window.hold.start()
    })
    await frame.locator('[data-testid="outline-preview"][data-count="1"]').waitFor({timeout:5000})
    assert.doesNotMatch(await preview.innerText(),/经营概|测试内容/)
    assert.deepEqual(await input.evaluate(()=>window.result.landed),[])
    await preview.screenshot({path:join(out,'native-outline.png'),scale:'css'})
    const size=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getContentSize())
    for(const [colorScheme,width] of [['dark',1024],['light',1366]]){
      await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,810),width)
      await page.emulateMedia({colorScheme})
      await page.waitForTimeout(350)
      assert.ok(await preview.evaluate(el=>el.clientWidth>0&&el.scrollWidth<=el.clientWidth+1))
      await page.screenshot({path:join(out,'outline-'+colorScheme+'.png'),scale:'css'})
    }
    await app.evaluate(({BrowserWindow},s)=>BrowserWindow.getAllWindows()[0].setContentSize(...s),size)
    await input.evaluate(()=>window.hold.outline())
    const draft=frame.getByTestId('page-draft')
    await draft.waitFor({timeout:12000})
    assert.equal(await preview.count(),0)
    await draft.screenshot({path:join(out,'native-first-draft.png'),scale:'css'})
    await input.evaluate(()=>window.hold[1]())
    await title.getByText('未保存').waitFor({timeout:12000})
    assert.deepEqual(await input.evaluate(()=>window.result.landed),[1])
    console.log('PASS first draft rendered and first page landed before the second completed')
    await input.evaluate(()=>window.hold[2]())
    await title.filter({hasText:' / 4'}).waitFor({timeout:35000})
    await frame.locator('.ai-stop-btn').waitFor({state:'hidden'})
    await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
    const result=await input.evaluate(()=>window.result)
    assert.deepEqual(result.templates,reference||mode==='auto'?[true]:[])
    assert.equal(result.styles,mode==='free'&&!reference?1:0)
    assert.equal(result.plans,1)
    assert.deepEqual(result.reviews.map(r=>[r.stage,r.verified,r.changed]),[['outline',true,1],['deck',true,undefined]])
    assert.deepEqual(result.landed,[1,2,3,4])
    assert.equal(await draft.count(),0)
    assert.deepEqual(result.pages,['ok','ok','ok','ok'])
    console.log('PASS native plan, slide generation and validation',JSON.stringify(result))
    const name='slides-'+Date.now()+'.pptx'
    await Promise.all([fileAction(page)('另存为'),nativePicker(join(out,name))])
    await title.filter({hasText:name}).waitFor()
    console.log('PASS native PPT',name)
  }catch(e){
    console.log((await frame.locator('.ai-dock').innerText()).slice(-500))
    console.log(await input.evaluate(()=>window.result))
    throw e
  }
}
