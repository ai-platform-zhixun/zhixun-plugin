import assert from 'node:assert/strict'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const label='转入文档工作台'
const edited='# 经核对的标题\n- 合成区域业绩'
const prompt={表格:'请将以下资料整理为可核对的表格。',演示:'根据以下资料制作一份演示文稿。'}
async function review(page,answer,action){
  const trigger=page.getByRole('button',{name:label,exact:true})
  await trigger.click()
  const dialog=page.getByRole('dialog',{name:label,exact:true})
  const field=dialog.getByLabel('待转入正文')
  assert.equal(await field.inputValue(),answer)
  await field.fill(edited)
  await dialog.getByRole('button',{name:action,exact:true}).click()
  await dialog.waitFor({state:'hidden',timeout:24000})
}
async function check(frame,action,where){
  const compose=frame.locator(action==='表格'?'.ai-composer textarea:visible':'.ai-dock textarea:visible').first()
  await compose.waitFor({timeout:16000})
  await frame.locator(action==='表格'?'.ai-composer':'.ai-dock').first().waitFor()
  const expected=prompt[action]+'\n'+edited
  const element=await compose.elementHandle()
  const owner=await element.ownerFrame()
  await owner.waitForFunction(([node,value])=>node.value===value,[element,expected],{timeout:6500})
  assert.equal(await compose.inputValue(),expected)
  console.log('PASS prefilled reviewed reply, awaiting user send',where,action)
}
export async function desktopReplies(page,goHome){
  const answer='# 月度会议纪要\n- 汇总区域业绩'
  await review(page,answer,'取消')
  await page.locator('.zx-create:enabled').waitFor()
  for(const action of ['表格','演示']){
    await review(page,answer,action)
    await check(page.frameLocator('iframe.zx-office-frame:visible'),action,'desktop')
    await goHome(page)
  }
}

export async function webReplies({page,address,row,original,card,editor,plugin}){
  const answer='第一段资料。请核对第二段资料。'
  const selected='第二段资料'
  card.text=answer
  card.documents=[]
  let writes=0, runs=0
  page.on('request',request=>{
    const url=new URL(request.url())
    if(url.origin!==editor||request.method()!=='POST')return
    if(['/delivery','/files'].includes(url.pathname))writes++
    if(url.pathname==='/assistant'&&request.postDataJSON()?.op==='start')runs++
  })
  page.on('websocket',ws=>ws.on('framesent',({payload})=>{
    if(String(payload).includes('ai:stream"'))runs++
  }))
  const dir=fileURLToPath(new URL('../.evidence/office-dual-runtime/',import.meta.url))
  const trigger=page.getByRole('button',{name:label,exact:true})
  const dialog=page.getByRole('dialog',{name:label,exact:true})
  const field=dialog.getByLabel('待转入正文')
  row.detail={...original,workbenchId:undefined,executionScope:'ordinary'}
  const version=plugin.version
  for(const change of [
    ()=>{plugin.version='0.30.12'},
    ()=>{plugin.version=version;card.turnStatus=5},
    ()=>{card.turnStatus=3;card.role=1},
  ]){
    change()
    await page.goto(address.href)
    await page.getByText(answer,{exact:true}).first().waitFor()
    assert.equal(await trigger.count(),0)
  }
  card.role=2
  console.log('PASS hidden for old package, interrupted response and user message')
  for(const action of ['创建 Word 草稿','表格','演示']){
    const word=action==='创建 Word 草稿'
    row.detail=word?{...original,workbenchId:undefined,executionScope:'ordinary'}:original
    await page.setViewportSize({width:word?1024:1366,height:850})
    await page.emulateMedia({colorScheme:word?'dark':'light'})
    await page.goto(address.href)
    await trigger.waitFor()
    assert.equal(await trigger.count(),1)
    if(word){
      const answerText=page.getByText(answer,{exact:true}).first()
      await answerText.evaluate((root,selected)=>{
        const it=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
        for(let node=it.nextNode();node;node=it.nextNode()){
          const from=node.data.indexOf(selected)
          if(from<0)continue
          window.getSelection().setBaseAndExtent(node,from,node,from+selected.length)
          return
        }
        throw Error('找不到测试选段')
      },selected)
      await trigger.click()
      assert.equal(await field.inputValue(),selected)
      await field.fill('文'.repeat(15001))
      await dialog.getByRole('button',{name:'表格',exact:true}).click()
      await dialog.getByText('请将选段缩短至一万五千字以内。').waitFor()
      await dialog.getByRole('button',{name:'取消'}).click()
      await dialog.waitFor({state:'hidden'})
      assert.equal(writes,0)
      await page.evaluate(()=>window.getSelection().removeAllRanges())
      console.log('PASS selected reply, length limit and cancellation without a new file')
    }
    if(action!=='演示'){
      await trigger.click()
      assert.equal(await field.inputValue(),answer)
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight))
      await dialog.screenshot({animations:'disabled',path:join(dir,'reply-'+(word?'dark':'light')+'.png')})
      await page.keyboard.press('Escape')
      await dialog.waitFor({state:'hidden'})
    }
    await review(page,answer,action)
    const home=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
    const frame=await (await home.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    await home.waitForSelector('.zx-status fieldset:enabled',{timeout:15000})
    if(word){
      const doc=frame.locator('.ProseMirror').first()
      await doc.getByText('经核对的标题',{exact:true}).waitFor()
      await doc.getByText('• 合成区域业绩',{exact:true}).waitFor()
      await home.getByText('未保存',{exact:true}).waitFor()
      assert.ok(!(await doc.innerText()).includes(answer))
      await home.getByRole('button',{name:'保存',exact:true}).click()
      await home.getByText('已保存',{exact:true}).waitFor()
      console.log('PASS reviewed reply becomes editable Word draft then saved')
    }else await check(frame,action,'web')
  }
  assert.equal(writes,3)
  assert.equal(runs,0)
  console.log('PASS three user-confirmed new files without an automatic model turn')
}
