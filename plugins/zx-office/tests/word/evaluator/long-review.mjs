import {fileAction,goHome} from '../../../scripts/office-actions.mjs'
import assert from 'node:assert/strict'
import {readFile,copyFile,mkdir,unlink} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import {resolve,join} from 'node:path'

const fixture=await readFile(new URL('../templates/open-source-review/数据/材料/M4.txt',import.meta.url))
assert.equal(createHash('sha256').update(fixture).digest('hex'),'cdbc7e780b36df99c15a021fc6605fce6be8d2f6ae0a6344f459f1f77d5ebb51','Only the approved synthetic sample may leave this test')
const records=Array.from({length:2600},(_,i)=>'离线归档流水 '+i+'，运行记录正常，文档已归档。').join('\n')
const body=records+'\n'+fixture.toString('utf8')+'\n'+records.slice(0,23000)+'\n最终更正，演练编号为 QZ613。'
assert.ok(body.length>64000&&body.length<120000)
export const question='只核对安全核查记录。列出未关闭问题编号及状态、演练编号、补充意见的限制。保持原编号。'
export const files=[['审查.txt',body],['补充意见.txt','仅限乙区离线演练，不得上线。']]

export function verifyAnswer(text){
  assert.doesNotMatch(text,/偏移|字符位置|截断|跳号|归档完整性/)
  for(const match of [/未覆盖全文/,/SIM-07/i,/未关闭|未修复/,/QZ613/i,/乙区/,/不得上线|禁止上线|不允许上线/])assert.match(text,match)
}

export async function verifyLongReview(page,nativePicker,write,settleReport){
  const master=new URL('../../../src/templates/open-source-review/template.docx',import.meta.url)
  const hash=async file=>createHash('sha256').update(await readFile(file)).digest('hex')
  const original=await hash(master)
  assert.equal(original,'3a43d45ca88066af915269b3cc0163390dde8ea3152bf9f49ce0ac05236520a4')
  const dir=resolve(import.meta.dirname,'../../../.evidence')
  await mkdir(dir,{recursive:true})
  const path=join(dir,'oss-long-'+randomUUID()+'.docx')
  try{
    await copyFile(master,path)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(path)])
    const frame=page.frameLocator('iframe.zx-office-frame:visible')
    const editor=frame.locator('.ProseMirror').first()
    await editor.getByText('开源技术准入评估报告').first().waitFor()
    const snapshot=()=>editor.evaluate(el=>el.editor.state.doc.textContent)
    await frame.locator('button[aria-label="历史会话"]:enabled').first().waitFor({timeout:30000})
    await editor.evaluate(()=>document.fonts.ready.then(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))))
    const before=await snapshot()
    const composer=frame.locator('.ai-dock textarea:visible').first()
    const answers=frame.locator('.ai-msg-assistant')
    const count=await answers.count()
    await composer.evaluate((el,items)=>{
      const dataTransfer=new DataTransfer()
      for(const [name,text] of items)dataTransfer.items.add(new File([text],name,{type:'text/plain'}))
      el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}))
      window.longChecks=[]
      const stream=window.desktop.aiStream
      window.desktop.aiStream=req=>{
        window.longChecks.push({isolated:!!req.zxNoHistory,tools:req.tools?.length??0,
          sources:req.zxAssessment?.本次附件?.length,inline:JSON.stringify(req.messages).includes('QZ613')})
        return stream(req)
      }
    },files)
    try{
      await frame.locator('.ai-attachment-card').nth(1).waitFor({timeout:15000})
    }catch(error){
      console.log('Attachment status',await frame.locator('strong[role="status"]').allTextContents(),await frame.locator('.ai-attachment-card').count())
      throw error
    }
    const tables=()=>editor.evaluate(el=>{
      const rows=[]
      el.editor.state.doc.forEach(n=>{if(n.type.name==='docTable')rows.push(n.textContent)})
      return rows
    })
    const originalTables=await tables()
    assert.equal(originalTables.length,13)
    await composer.fill(write?'仅填写2.4安全审查表，按记录写明问题编号、未关闭状态、适用范围和补充意见。每格控制在80字以内，逐项区分已实测、未验证和待核，不能用一项测试推断另一项验证通过。其他内容保留。':question+'只在对话中回答，不改正文。')
    await composer.press('Enter')
    const busy=frame.locator('html[data-zx-writing]')
    await busy.waitFor({state:'attached',timeout:30000})
    await busy.waitFor({state:'detached',timeout:240000})
    await answers.nth(count).waitFor({state:'attached',timeout:12000})
    const answer=await answers.last().innerText()
    const checks=await editor.evaluate(()=>window.longChecks)
    console.log(JSON.stringify({checks,answer}))
    if(write){
      assert.ok(checks.some(r=>r.tools===1&&r.isolated&&r.sources===2&&!r.inline))
      const after=await tables()
      assert.deepEqual(after.filter((_,i)=>i!==4),originalTables.filter((_,i)=>i!==4))
      assert.match(after[4],/SIM-07/i)
      assert.match(after[4],/未关闭|未修复|未解决/)
      assert.match(after[4],/乙区/)
      assert.doesNotMatch(after[4],/【|偏移|截断|跳号/)
      await settleReport(editor)
      const target=join(dir,'oss-security-'+randomUUID()+'.docx')
      const click=fileAction(page)
      await Promise.all([click('另存为'),nativePicker(target)])
      await page.locator('.zx-status').getByText('未保存',{exact:true}).waitFor({state:'hidden',timeout:90000})
      const saved=await hash(target)
      await click('新建')
      await editor.getByText('引入必要性',{exact:false}).first().waitFor({state:'detached'})
      await goHome(page)
      await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(target)])
      await editor.locator('table').nth(12).waitFor({state:'attached',timeout:30000})
      assert.deepEqual(await tables(),after)
      assert.equal(await hash(target),saved)
      assert.equal(await hash(path),original)
      console.log('PASS long evidence to table 5 only, save as and reopen',target,saved)
      return
    }
    assert.deepEqual(checks,[{isolated:true,tools:0,sources:2,inline:false}])
    assert.equal(await snapshot(),before)
    assert.equal(await hash(path),original)
    verifyAnswer(answer)
    console.log('PASS read-only multi-file review, assistant isolation, middle, correction, supplemental restrictions and unchanged original')
  }finally{
    try{await unlink(path)}catch(e){if(e.code!=='ENOENT')throw e}
  }
}
