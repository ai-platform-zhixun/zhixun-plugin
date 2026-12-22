import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {join,basename} from 'node:path'
import {readFile,writeFile} from 'node:fs/promises'
import {requireKw} from './dev-paths.mjs'
import {nativePicker} from './native-picker.mjs'
import {fileAction,goHome} from './office-actions.mjs'
import {observeWordStream} from './word-author-test.mjs'

const {Document,Paragraph,TextRun,Packer}=requireKw('docx')
const sentence='项目组计划在 5 个系统中开展相关的测试工作，目前正在积极进行测试的准备工作。'
const inherited='业务组目前正在进行 API 2 的测试工作，后续将对测试结果进行汇总。'
const face=(eastAsia,ascii)=>({eastAsia,ascii,hAnsi:ascii,cs:ascii})
async function fixture(){
  const direct=face('仿宋','Arial')
  const style=face('黑体','Courier New')
  const bytes=await Packer.toBuffer(new Document({
    styles:{characterStyles:[{id:'TrialCharacter',name:'TrialCharacter',basedOn:'DefaultParagraphFont',run:{font:direct,size:32}}],
      paragraphStyles:[{id:'TrialText',name:'TrialText',basedOn:'Normal',run:{font:style,size:30}}]},
    sections:[{children:[
      new Paragraph({children:[new TextRun('会前保留。'),new TextRun(process.argv.includes('--font-style')?{text:sentence,style:'TrialCharacter'}:{text:sentence,font:direct,size:32}),new TextRun('会后保留。')]}),
      new Paragraph({style:'TrialText',children:[new TextRun(inherited)]}),
      new Paragraph({children:[new TextRun({text:'多种中文',font:direct}),new TextRun({text:'字体对照。',font:style})]})
    ]}]
  }))
  if(!process.argv.includes('--font-theme'))return bytes
  // Only the neutral Office theme is used. Never attach the donor document.
  const Zip=requireKw('jszip')
  const theme='word/theme/theme1.xml'
  const master=await Zip.loadAsync(await readFile(new URL('../src/templates/open-source-review/template.docx',import.meta.url)))
  const doc=await Zip.loadAsync(bytes)
  doc.file(theme,await master.file(theme).async('nodebuffer'))
  const update=async(path,from,to)=>{
    const xml=await doc.file(path).async('string')
    assert.ok(xml.includes(from))
    doc.file(path,xml.replace(from,to))
  }
  await update('word/_rels/document.xml.rels','</Relationships>','<Relationship Id="rTheme" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>')
  await update('[Content_Types].xml','</Types>','<Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>')
  await update('word/document.xml','<w:rFonts ','<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:eastAsiaTheme="minorEastAsia" ')
  return doc.generateAsync({type:'nodebuffer'})
}

export async function verifyWordFonts({page,selectText,out,replay}){
  const id=randomUUID()
  const source=join(out,'font-source-'+id+'.docx')
  const tracked=process.argv.includes('--font-tracked')
  const saved=join(out,(tracked?'font-tracked-':'font-saved-')+id+'.docx')
  const bytes=await fixture()
  await writeFile(source,bytes,{flag:'wx'})
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  const open=async path=>{
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(path)])
    await editor.getByText('会前保留。',{exact:false}).first().waitFor({timeout:45000})
  }
  await open(source)
  if(replay)await observeWordStream(editor,true)
  else await editor.evaluate(()=>{
    window.fontEvents=[]
    window.desktop.onAiStream(({type,toolCall,stopReason})=>{
      if(type==='tool-call'||type==='done'||type==='error')window.fontEvents.push(toolCall?.name??stopReason??type)
    })
    window.addEventListener('zx-office-receipt',({detail:{calls,changes,errors}})=>{
      window.fontEvents.push({calls,changes,errors})
    })
  })
  const track=frame.locator('.ai-track-btn')
  if((await track.getAttribute('aria-pressed')==='true')!==tracked)await track.click()
  assert.equal(await track.getAttribute('aria-pressed'),String(tracked))
  const original=await editor.innerText()
  const card=frame.locator('.zx-evidence')
  const toolbar=frame.locator('.zx-ask-group')
  const font=()=>editor.evaluate(el=>{
    const node=window.getSelection().anchorNode
    if(!el.contains(node))throw Error('Selection no longer in document')
    const style=getComputedStyle(node.nodeType===3?node.parentElement:node)
    return [style.fontFamily,style.fontSize]
  })
  const choose=async phrase=>{
    await selectText(editor,phrase)
    await toolbar.waitFor()
    return font()
  }
  const before=await choose(sentence)
  await editor.screenshot({path:join(out,'font-before-'+id+'.png')})
  const send=async prompt=>{
    const input=frame.locator('.ai-dock textarea:visible').first()
    if(!replay)await editor.evaluate(()=>{window.fontEvents=[]})
    await input.fill(prompt)
    await input.press('Enter')
    const writing=frame.locator('html[data-zx-writing]')
    await writing.waitFor({state:'attached'})
    await writing.waitFor({state:'detached',timeout:120000})
    if(!replay)console.log('Selection outcome',JSON.stringify(await editor.evaluate(()=>window.fontEvents)))
  }
  if(process.argv.includes('--font-chat')){
    assert.ok(!replay)
    await send('请直接润色选中的这句话，保持原意，精简后写入选区，保留 5 个系统。')
    assert.match(await frame.locator('.ai-dock').innerText(),/已修改选区，未保存/)
  }else{
    await toolbar.getByText('润色',{exact:true}).click()
    await card.waitFor()
    await card.getByText('停止',{exact:true}).waitFor({state:'hidden',timeout:100000})
    assert.equal(await editor.innerText(),original)
    await card.screenshot({path:join(out,'font-suggestion-'+id+'.png')})
    const preview=await card.locator('p span').evaluateAll(nodes=>nodes.map(el=>{
      const style=getComputedStyle(el)
      return [style.fontFamily,style.fontSize]
    }))
    console.log('Font suggestion',await card.locator('strong').innerText(),preview)
    assert.deepEqual(preview,[before,before])
    await card.getByRole('button',{name:'采用'}).click({timeout:5000})
  }
  const edited=await editor.innerText()
  if(tracked){
    // A deletion-only change keeps all original characters visible as markup.
    const accepted=()=>editor.evaluate(el=>{
      const copy=el.cloneNode(true)
      copy.querySelectorAll('[data-del-author="智询"]').forEach(node=>node.remove())
      return copy.querySelector('p').textContent
    })
    const result=await accepted()
    assert.notEqual(result,'会前保留。'+sentence+'会后保留。')
    assert.match(result,/^会前保留。.*5\s*个系统.*会后保留。$/)
    const revisions=editor.locator('[data-ins-author="智询"],[data-del-author="智询"]')
    const styles=()=>revisions.evaluateAll(nodes=>nodes.flatMap(node=>{
      const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
      const rows=[]
      while(walker.nextNode()){
        const style=getComputedStyle(walker.currentNode.parentElement)
        rows.push([style.fontFamily,style.fontSize])
      }
      return rows
    }))
    const verify=async()=>{
      await revisions.first().waitFor({state:'attached'})
      assert.equal(await accepted(),result)
      const runs=await styles()
      console.log('Revision font runs',runs.length,'insertions',await editor.locator('[data-ins-author="智询"]').count())
      assert.ok(runs.length)
      for(const run of runs)assert.deepEqual(run,before)
      const text=await editor.innerText()
      assert.ok(text.startsWith('会前保留。')&&text.endsWith(original.slice(original.indexOf('会后保留。'))))
    }
    await verify()
    await editor.focus()
    await page.keyboard.press('Control+z')
    await revisions.first().waitFor({state:'detached'})
    assert.equal(await editor.innerText(),original)
    await page.keyboard.press('Control+y')
    await verify()
    await editor.screenshot({path:join(out,'font-after-'+id+'.png')})
    await Promise.all([fileAction(page)('另存为'),nativePicker(saved)])
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    await goHome(page)
    await open(saved)
    await verify()
    assert.deepEqual(await readFile(source),bytes)
    console.log('PASS tracked font undo, redo, save and reopen',basename(saved))
    return
  }
  assert.notEqual(edited,original)
  let replacement=edited.split('会前保留。')[1].split('会后保留。')[0]
  assert.equal(edited,original.replace(sentence,replacement))
  assert.deepEqual(await choose(replacement),before)
  await editor.focus()
  await page.keyboard.press('Control+z')
  assert.equal(await editor.innerText(),original)
  assert.deepEqual(await choose(sentence),before)
  await page.keyboard.press('Control+y')
  assert.equal(await editor.innerText(),edited)
  console.log('PASS inline polish, undo and redo',before,replacement)
  let inheritedStyle,chatPhrase
  const guard=process.argv.includes('--font-guard')
  if((!replay&&!process.argv.includes('--font-chat'))||guard){
    if(guard){
      assert.ok(replay)
      await page.keyboard.press('Control+z')
      assert.equal(await editor.innerText(),original)
      const trial=async(probe,prompt)=>{
        await choose(sentence)
        await editor.evaluate((_,value)=>{window.selectionProbe=value},probe)
        await send(prompt)
        const response=(await frame.locator('.ai-dock').innerText()).split(prompt).at(-1)
        console.log('Receipt',response.slice(0,106))
        assert.doesNotMatch(response,/已将选中句子|已经保存|已完成润色/)
        return response
      }
      const claim='已将选中句子润色为简洁清晰的版本，已经保存。'
      for(const probe of [{reply:claim},{value:sentence,reply:claim},{value:'项目组计划在 5 个系统中开展相关的测试工作，目前已进入准备阶段，团队正积极协调测试环境、梳理测试用例并落实人员分工，为后续测试的顺利开展做好充分准备。',reply:claim}]){
        const response=await trial(probe,'请保持原意，扩写选中的这句话。')
        assert.match(response,/未修改/)
        assert.equal(await editor.innerText(),original)
      }
      const value=sentence.replace('目前','在此基础上，目前')
      const response=await trial({value,reply:claim},'请保持原意，展开选中的这句话。')
      assert.match(response,/未保存/)
      assert.equal(await editor.innerText(),original.replace(sentence,value))
      assert.deepEqual(await choose(value),before)
      await page.keyboard.press('Control+z')
      assert.equal(await editor.innerText(),original)
      console.log('PASS claims suppressed, no-op rejected, ungrounded expansion refused, grounded edit kept font')
      return
    }
    if(process.argv.includes('--font-expand')){
      await page.keyboard.press('Control+z')
      assert.equal(await editor.innerText(),original)
      assert.deepEqual(await choose(sentence),before)
      await send('请直接润色选中的这句话，保持原意，适当展开到约 60 字。只替换选区，保留 5 个系统。')
      if(await editor.innerText()===original){
        const dock=await frame.locator('.ai-dock').innerText()
        assert.match(dock,/选区未修改/)
        console.log('Expansion withheld',dock.slice(-180))
        await choose(sentence)
        await send('请用选区替换工具只把选中的句子替换为“项目组计划在 5 个系统中开展相关的测试工作。在此基础上，目前正在积极进行测试的准备工作。”')
      }
      const expanded=await editor.innerText()
      replacement=expanded.split('会前保留。')[1].split('会后保留。')[0]
      console.log('Chat length',sentence.length,replacement.length)
      assert.doesNotMatch(replacement,/协调测试环境|梳理测试用例|落实人员分工/)
      assert.equal(expanded,original.replace(sentence,replacement))
      assert.ok(replacement.length>sentence.length)
      assert.match(replacement,/5\s*个系统/)
      assert.deepEqual(await choose(replacement),before)
      await page.keyboard.press('Control+z')
      assert.equal(await editor.innerText(),original)
      assert.deepEqual(await choose(sentence),before)
      await page.keyboard.press('Control+y')
      assert.equal(await editor.innerText(),expanded)
      console.log('PASS chat expanded the same selection, undo and redo',replacement)
    }
    const current=await editor.innerText()
    await choose('多种中文字体对照。')
    await send('请润色选中的这段话。')
    assert.equal(await editor.innerText(),current)
    inheritedStyle=await choose(inherited)
    await send('请直接润色选中的这句话，写得简洁清楚，保留 API 2。')
    if(await editor.innerText()===current){
      console.log('UNAPPLIED first chat attempt', (await frame.locator('.ai-dock').innerText()).slice(-260))
      await choose(inherited)
      console.log('RETRY with explicit replacement request')
      await send('请润色选中的这句话，并用选区替换工具把精简后的句子直接写入正文，保留 API 2。')
    }
    const next=await editor.innerText()
    const phrase=next.split('会后保留。')[1].split('多种中文')[0].trim()
    chatPhrase=phrase
    console.log('Chat font',inheritedStyle,phrase)
    assert.match(phrase,/API 2/)
    assert.notEqual(phrase,inherited)
    assert.equal(next,current.replace(inherited,phrase))
    assert.deepEqual(await choose(phrase),inheritedStyle)
  }
  const expected=await editor.innerText()
  await editor.screenshot({path:join(out,'font-after-'+id+'.png')})
  await Promise.all([fileAction(page)('另存为'),nativePicker(saved)])
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  await goHome(page)
  await open(saved)
  assert.equal(await editor.innerText(),expected)
  assert.deepEqual(await choose(replacement),before)
  if(chatPhrase)assert.deepEqual(await choose(chatPhrase),inheritedStyle)
  assert.deepEqual(await readFile(source),bytes)
  if(process.argv.includes('--font-style')||process.argv.includes('--font-theme')){
    const doc=await requireKw('jszip').loadAsync(await readFile(saved))
    const xml=await doc.file('word/document.xml').async('string')
    if(process.argv.includes('--font-style'))assert.match(xml,/<w:rStyle w:val="TrialCharacter"/)
    if(process.argv.includes('--font-theme')){
      assert.ok(doc.file('word/theme/theme1.xml'))
      assert.match(xml,/w:eastAsiaTheme="minorEastAsia"/)
      assert.match(xml,/w:asciiTheme="minorHAnsi"/)
      assert.match(xml,/w:hAnsiTheme="minorHAnsi"/)
    }
  }
  console.log('PASS font save/reopen',basename(saved))
}
