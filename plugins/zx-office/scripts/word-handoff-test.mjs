import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {readdir,readFile,rename,unlink,writeFile} from 'node:fs/promises'
import {basename,join,resolve} from 'node:path'
import {devRoot} from './dev-paths.mjs'
import {fileAction,goHome} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'

const out=resolve(import.meta.dirname,'../.evidence')
const fixtures=join(devRoot,'智询设计/Word人机同写试点/outputs/word-cowriting-09/合成样本')
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
async function inputs(){
  const files=await Promise.all(['F-对照提案.txt','G-对照转录.txt'].map(file=>readFile(join(fixtures,file))))
  assert.deepEqual(files.map(hash),[
    'aea76879aff683d3bc974e22fbe8a302df816497af9c715182563eae242be7ed',
    '06080e9f78f95a7c42079d23bb8491246b449aa57849e27ba61c06cd28f05293'
  ])
  return files
}
export async function task(){
  return '根据以下合成记录只写清岚组件议题，分申请、会议决定两段，用阿拉伯数字，区分申请与决定。会议决定用一句话写清最终同意在哪个环境对几个系统开展验证以及生产限制，不写其他议题或人名。\n'+
    (await inputs()).join('\n')+'\n'
}
function review(text){
  text=text.replace(/系统数量(?:为|是)\s*(\d+)\s*个/g,'$1 个系统')
  assert.match(text,/清岚组件/)
  assert.match(text,/申请[^\n。]{0,40}(?<!\d)6\s*个系统/)
  assert.match(text,/测试环境[^。\n]{0,30}(?<!\d)3\s*个系统|(?<!\d)3\s*个系统[^。\n]{0,30}测试环境/)
  assert.match(text,/生产[^。\n]{0,12}(?:不|未|暂缓|禁止)|(?:不|未|禁止|暂缓)[^。\n]{0,15}生产/)
  assert.doesNotMatch(text,/石竹|星桥|5\s*个系统/)
}

export async function verify({page,select,profile,marker}){
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  const original=join(profile,'local-data/workspaces/DCE-SUPER-HARNESS/default-workspace',marker+'.md')
  const initial=await readFile(original)
  const paragraphs=()=>editor.evaluate(el=>{
    const lines=[]
    el.editor.state.doc.descendants(n=>{if(n.isTextblock&&n.textContent.trim())lines.push(n.textContent)})
    return lines
  })
  const markdown=initial.toString()
  const draft=await paragraphs()
  review(markdown)
  review(draft.join('\n'))
  const clean=text=>text.replace(/^[#>\s*-]+/gm,'').replace(/[\s*_`]/g,'')
  const counts=text=>[6,3].map(n=>Array.from(text.matchAll(new RegExp('(?<!\\d)'+n+'\\s*个系统','g'))).length)
  const originalCounts=counts(markdown)
  const result={markdown,draft,originalCounts,draftCounts:counts(draft.join('\n'))}
  const record=join(out,marker+'-handoff.json')
  await writeFile(record,JSON.stringify(result,null,2))
  assert.equal(clean(draft.join('\n')),clean(markdown),'Markdown to Word changed the body')
  assert.deepEqual(result.draftCounts,originalCounts)
  console.log('PASS main chat generated F/G minutes, deliverable card and editable unsaved Word draft')
  const click=fileAction(page)
  const chip=frame.locator('.ai-attachment-card')
  const status=page.locator('.zx-status')
  const saveAs=async file=>{
    await Promise.all([click('另存为'),nativePicker(file)])
    await status.getByText(basename(file),{exact:false}).first().waitFor()
    await status.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    return hash(await readFile(file))
  }
  const id=randomUUID()
  const saved=join(out,'draft-'+id+'.docx')
  const renamed=join(out,'renamed-'+id+'.docx')
  const delivery=join(out,'handoff-'+id+'.docx')
  const source=join(out,'handoff-'+id+'.txt')
  const transcript=(await inputs())[1]
  await writeFile(source,transcript,{flag:'wx'})
  const attach=async()=>{
    await frame.locator('.ai-plus-btn:visible').first().click()
    await Promise.all([frame.locator('.ai-plus-item').first().click(),nativePicker(source)])
    await chip.waitFor()
  }
  try{
    await attach()
    const ask=frame.locator('.ai-dock textarea:visible').first()
    await ask.fill('只回答清岚组件最后同意几个系统、什么环境、是否批准生产。使用阿拉伯数字，勿改正文。')
    const before=await editor.innerText()
    await ask.press('Enter')
    const response=frame.locator('.ai-msg-assistant').last()
    await response.filter({hasText:/(?<!\d)3\s*个系统|系统数量(?:为|是)\s*3\s*个/}).waitFor({timeout:120000})
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached'})
    assert.match(await response.innerText(),/测试/)
    assert.match(await response.innerText(),/未|不|否/)
    assert.equal(await editor.innerText(),before)
    await editor.focus()
    await page.keyboard.press('Control+End')
    await page.keyboard.press('Enter')
    const note='人工补记：请项目组归档验证记录。'
    await page.keyboard.insertText(note)
    await editor.getByText(note,{exact:false}).first().waitFor()
    const sha=await saveAs(saved)
    console.log('PASS read-only follow-up, human text and first save',sha)
    await click('新建')
    await chip.waitFor({state:'detached'})
    await goHome(page)
    await page.getByRole('button',{name:'返回智询',exact:true}).click()
    await select('Word')
    await page.getByRole('group',{name:'文档导航'}).getByRole('button',{name:'最近文件',exact:true}).click()
    await page.locator('.zx-docs button').filter({hasText:basename(saved)}).first().click()
    const check=async()=>{
      await editor.getByText(note,{exact:false}).first().waitFor()
      review(await editor.innerText())
      await chip.waitFor()
      await frame.locator('.ai-msg-historic').filter({hasText:'清岚组件最后同意'}).first().waitFor()
    }
    await check()
    console.log('PASS sidebar re-entry, recent file, attachment and conversation restored')
    await click('新建')
    await chip.waitFor({state:'detached'})
    await goHome(page)
    await rename(saved,renamed)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(renamed)])
    await check()
    console.log('PASS same-volume rename preserved document, attachment and conversation')
    const delivered=await saveAs(delivery)
    await chip.waitFor({state:'detached'})
    await frame.locator('.ai-msg-historic').first().waitFor({state:'detached'})
    await click('新建')
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(delivery)])
    await editor.getByText(note,{exact:false}).first().waitFor()
    await frame.locator('.ai-panel-header [aria-label="历史会话"]:enabled').waitFor()
    review(await editor.innerText())
    const reopened=await paragraphs()
    await writeFile(record,JSON.stringify({...result,reopened,delivered},null,2))
    assert.deepEqual(reopened,[...draft,note],'Save As or reopening changed the minutes')
    console.log('PASS unchanged through conversion and reopening, application and decision counts',originalCounts)
    assert.equal(await chip.count(),0)
    assert.equal(await frame.locator('.ai-msg-historic').count(),0)
    await attach()
    await chip.locator('button').click()
    await chip.waitFor({state:'detached'})
    await click('新建')
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(renamed)])
    await check()
    console.log('PASS reselecting and removing the same source in the copy does not detach it from the first document')
    assert.equal(hash(await readFile(renamed)),sha)
    assert.equal(hash(await readFile(delivery)),delivered)
    assert.deepEqual(await readFile(original),initial)
    assert.deepEqual(await readFile(source),transcript)
    await inputs()
    console.log('PASS Save As, reopened separate copy, no inherited chat or material, originals unchanged',delivered)
    assert.ok(originalCounts.every(n=>n<=1),'Repeated quantity already in the main chat document')
  }finally{await unlink(source)}
}

export async function verifyFallback(page){
  const expected=process.argv.find(arg=>arg.startsWith('--handoff-sha='))?.slice(14)
  assert.match(expected,/^[a-f0-9]{64}$/)
  const files=await readdir(out,{withFileTypes:true})
  const sample=files.filter(f=>f.isFile()&&/^handoff-[a-f0-9-]{36}\.docx$/.test(f.name))
  const copy=join(out,'rollback-'+randomUUID()+'.docx')
  const saved=join(out,'rollback-'+randomUUID()+'.docx')
  const file=await Promise.all(sample.map(async f=>readFile(join(out,f.name))))
  const bytes=file.find(data=>hash(data)===expected)
  assert.ok(bytes,'Missing verified synthetic handoff')
  await writeFile(copy,bytes,{flag:'wx'})
  try{
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(copy)])
    const frame=page.frameLocator('iframe.zx-office-frame:visible')
    const editor=frame.locator('.ProseMirror').first()
    await editor.getByText(/人工补记/).first().waitFor()
    review(await editor.innerText())
    await editor.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.press('Shift+Home')
    assert.equal(await frame.locator('.zx-ask-group,.zx-evidence').count(),0)
    await page.keyboard.press('Control+End')
    await page.keyboard.press('Enter')
    await page.keyboard.insertText('离线复核通过。')
    await editor.getByText(/离线复核通过/).first().waitFor()
    await Promise.all([fileAction(page)('另存为'),nativePicker(saved)])
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    await fileAction(page)('新建')
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(saved)])
    await editor.getByText(/离线复核通过/).first().waitFor()
    review(await editor.innerText())
    assert.equal(hash(await readFile(copy)),expected)
    await fileAction(page)('新建')
    console.log('PASS feature off, no key, delivered file editable, saved and reopened, source unchanged',expected)
  }finally{
    for(const path of [saved,copy])await unlink(path).catch(error=>{if(error.code!=='ENOENT')throw error})
  }
}
