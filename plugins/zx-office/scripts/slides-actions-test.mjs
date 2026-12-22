import {desktopFile} from "./dev-paths.mjs"
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {nativePicker} from './native-picker.mjs'
import {fileAction,goHome} from './office-actions.mjs'

// Generate fresh text boxes so neither page depends on a previous model run.
function sample(path){
  execFileSync('python',['-c',`
import sys
from pptx import Presentation
from pptx.util import Inches, Pt
deck = Presentation()
deck.slide_width = Inches(13.333)
deck.slide_height = Inches(7.5)
for lines in [
    ['试运行进度', '计划交付 100 项', '实际交付 80 项', '完成率 90%'],
    ['后续安排', '请各小组按时提夸周报。', '每周五汇总问题清单。']
]:
    page = deck.slides.add_slide(deck.slide_layouts[6])
    for i, text in enumerate(lines):
        box = page.shapes.add_textbox(Inches(1.2 if i % 2 else 0.5), Inches(0.6 + i*1.3), Inches(10), Inches(1))
        box.text_frame.auto_size = None
        box.text = text
        box.text_frame.paragraphs[0].runs[0].font.size = Pt(22)
deck.save(sys.argv[1])
`,path],{windowsHide:true})
}

// Exercise the desktop's actual model adapter in the standalone native editor.
export async function mountOfficeTestHost(){
  assert.ok(process.env.MIMO_API_KEY,'Missing MiMo credential')
  const local=createRequire(desktopFile('packages/llm/llm-pi-ai/package.json'))
  const load=id=>import(pathToFileURL(local.resolve(id)))
  const {Context}=await load('@deepseek-ai/cordis')
  const {default:runtime}=await load('@deepseek-ai/dsh-llm')
  const provider=await load('@deepseek-ai/dsh-llm-pi-ai')
  const desktop=createRequire(desktopFile('apps/desktop/package.json'))
  const config=desktop('js-yaml').load(await readFile(desktopFile('apps/desktop/resources/desktop-pilot.patch.yml'),'utf8'))
  const route='mimo-token-plan'
  const profile=config.find(p=>p.id==='llm-pi-ai').config.providers[route]
  assert.equal(profile.baseURL,'https://token-plan-cn.xiaomimimo.com/v1')
  assert.equal(profile.apiKeyEnv,'MIMO_API_KEY')
  const ctx=new Context()
  const close=()=>ctx.fiber.dispose()
  try{
    await ctx.plugin(runtime)
    await ctx.plugin(provider,{providers:{[route]:profile}})
    const selection={currentSelection:()=>({provider:route,model:'mimo-v2.6-flash'})}
    return {get:name=>name==='agentDefaultModel'?selection:ctx.get(name),close}
  }catch(error){
    await close()
    throw error
  }
}

export async function verifySlideActions(page,out,app,live=!app){
  if(app)await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  const id=Date.now()
  const input=join(out,'slides-source-'+id+'.pptx')
  const output=join(out,'slides-'+id+'.pptx')
  const evidence=join(out,'actions-'+id)
  await mkdir(evidence)
  sample(input)
  const original=await readFile(input)
  const click=fileAction(page)
  const frame=page.frameLocator('.zx-slides-frame')
  const title=page.locator('.zx-slides .zx-book-title')
  const buttons=frame.locator('.rb-big.ai-entry').filter({hasText:/AI 美化|AI 内容审校/})
  const read=()=>frame.locator('body').evaluate(async()=> (await window.slidesApi.getRenderSlides()).map(s=>s.nodes))
  const saveShot=async(locator,name)=>locator.screenshot({path:join(evidence,name+'.png'),scale:'css'})
  const open=async path=>{
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(path)])
    await title.filter({hasText:'1 / 2'}).waitFor()
  }
  const run=async(name,number)=>{
    const start=Date.now()
    const selector=app?'.stage-ai-btn':'.rb-big.ai-entry'
    const replies=frame.locator('.ai-msg-assistant')
    const first=await replies.count()
    await frame.locator(selector).filter({hasText:name}).click()
    await frame.locator('.ai-msg-user').nth(number).waitFor({state:'attached'})
    await replies.nth(first).waitFor({state:'attached'})
    await frame.locator('.ai-stop-btn:visible,.ai-msg-streaming:visible').first().waitFor({state:'hidden',timeout:live?600000:15000})
    // A turn can render separate assistant messages for tool activity and the answer.
    const text=(await replies.allInnerTexts()).slice(first).join('\n')
    await writeFile(join(evidence,number+'.txt'),text)
    console.log(name,Math.round((Date.now()-start)/1000)+'s',text.slice(0,350))
    assert.equal(await frame.locator('.ai-msg-error').count(),0)
    return text
  }
  console.log('PPT actions sample',id)
  try {
    await title.filter({hasText:'1 / 1'}).waitFor()
    await buttons.first().waitFor()
    assert.equal(await buttons.count(),2)
    for(const button of await buttons.all()) assert.ok(await button.isDisabled())
    await open(input)
    await buttons.first().waitFor()
    for(const button of await buttons.all())assert.ok(await button.isEnabled())
    assert.equal(await frame.locator('button').filter({hasText:/AI 配图|AI 事实核查/}).count(),0)
    assert.equal(await frame.locator('.stage-ai-btn').filter({hasText:/AI 美化|AI 内容审校/}).count(),2)
    for(const [colorScheme,width] of [['dark',1100],['light',1440]]){
      if(app)await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setContentSize(width,860),width)
      else await page.setViewportSize({width,height:860})
      await page.emulateMedia({colorScheme})
      await page.waitForTimeout(400)
      await saveShot(buttons.first().locator('..'),colorScheme)
    }
    console.log('PASS both toolbars, blank and populated deck')
    const before=await read()
    await saveShot(frame.locator('.stage-scale'),'before')
    if(!live){
      await frame.locator('body').evaluate(()=>{
        const listeners=new Set()
        window.actionTools=[]
        Object.assign(window.slidesApi,{
          onAiStream(callback){listeners.add(callback);return ()=>listeners.delete(callback)},
          async aiStream({requestId,tools,messages}){
            window.actionTools.push({names:tools.map(t=>t.name),images:messages.some(m=>m.images?.length)})
            for(const send of listeners){
              send({requestId,type:'delta',text:'离线工具权限测试'})
              send({requestId,type:'done'})
            }
          }
        })
      })
      await run('AI 内容审校',0)
      await run('AI 美化',1)
      const [review,edit]=await frame.locator('body').evaluate(()=>window.actionTools)
      assert.ok(review.names.includes('read_slide')&&!review.names.includes('apply_ops')&&!review.names.includes('generate_deck'))
      assert.ok(edit.names.includes('apply_ops'))
      assert.ok(!review.images&&!edit.images)
      assert.deepEqual(await read(),before)
      console.log('PASS offline review and editing tool permissions')
      return
    }
    const review=await run('AI 内容审校',0)
    assert.deepEqual(await read(),before)
    assert.equal(await title.getByText('未保存').count(),0)
    console.log('PASS review left both slides unchanged')
    await run('AI 美化',1)
    await title.getByText('未保存').waitFor()
    const after=await read()
    assert.notDeepEqual(after[0],before[0])
    assert.deepEqual(after[1],before[1])
    await saveShot(frame.locator('.stage-scale'),'after')
    await Promise.all([click('另存为'),nativePicker(output)])
    await title.filter({hasText:'slides-'+id}).waitFor()
    await click('新建')
    await title.filter({hasText:'1 / 1'}).waitFor()
    await open(output)
    await frame.locator('.ai-msg-user').filter({hasText:'审校整份'}).first().waitFor()
    await frame.locator('.ai-msg-user').filter({hasText:'美化当前页'}).first().waitFor()
    await saveShot(frame.locator('.stage-scale'),'reopened')
    assert.deepEqual(await readFile(input),original)
    console.log('PASS changed only page one, saved as, reopened with history, original intact')
    const reopened=await read()
    const text=nodes=>nodes.flatMap(node=>node.type==='group'?text(node.children):
      (node.text?.lines??[]).map(line=>line.runs.map(run=>run.text).join('')))
    assert.deepEqual(text(reopened[1]),text(before[1]))
    const numbers=nodes=>text(nodes).join(' ').match(/\d+%?/g)?.sort()
    assert.deepEqual(numbers(reopened[0]),numbers(before[0]),'Beautify changed the numbers')
    assert.match(review,/80\s*[%％]/)
    assert.match(review,/提夸|提交/)
  } catch(error) {
    console.log('PPT controls',await frame.locator('.rb-big.ai-entry,.stage-ai-btn').allTextContents().catch(()=>[]))
    await page.screenshot({path:join(evidence,'failure.png'),scale:'css'}).catch(()=>{})
    throw error
  }
}
