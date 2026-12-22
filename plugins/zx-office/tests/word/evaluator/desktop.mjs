/** Only the isolated Windows desktop test may invoke this acceptance path. */
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {copyFile,mkdir,readFile,unlink,writeFile} from 'node:fs/promises'
import {basename,join,resolve} from 'node:path'
import {createFile,fileAction,goHome} from '../../../scripts/office-actions.mjs'

const office=resolve(import.meta.dirname,'../../..')
const suite=import.meta.dirname
const sha=async file=>createHash('sha256').update(await readFile(file)).digest('hex')
const compact=s=>s.replace(/\s+/gu,'')
function evaluate(...args){
  const out=execFileSync('py',['-3','-B','评测.py',...args],{cwd:suite,maxBuffer:16*1024*1024,windowsHide:true,encoding:'utf8'})
  return JSON.parse(out)
}
const option=(key,fallback)=>process.argv.find(arg=>arg.startsWith(key+'='))?.slice(key.length+1)??fallback

async function settleReport(editor){
  const deadline=Date.now()+20000
  let previous='',stable=0
  while(Date.now()<deadline){
    const value=compact(await editor.innerText())
    if(value&&value===previous)stable++
    else stable=0
    if(stable>=8)return
    previous=value
    await new Promise(resolve=>setTimeout(resolve,300))
  }
  throw Error('等待目录和分页稳定超时')
}

export async function verifyWord({page,live,installerHash,nativePicker}){
  const profile=option('--template',JSON.parse(await readFile(join(suite,'../配置.json'),'utf8')).default)
  assert.match(profile,/^[a-z0-9][a-z0-9-]*$/)
  const selected=option('--case','')
  if(selected==='LONG-REVIEW'||selected==='LONG-WRITE'){
    assert.ok(live&&profile==='open-source-review'&&process.argv.includes('--attachments'))
    const {verifyLongReview}=await import('./long-review.mjs')
    return verifyLongReview(page,nativePicker,selected==='LONG-WRITE',settleReport)
  }
  assert.ok(!selected||/^[A-Z][A-Z0-9_-]*$/.test(selected),'场景编号错误')
  assert.ok(live?!selected.startsWith('W'):!selected||selected==='W01','写作场景需要 --live')
  const prompt=option('--prompt','')
  if(prompt)assert.match(prompt,/^v[1-9]\d*$/)
  const holdout=process.argv.includes('--holdout')
  const blank=live&&process.argv.includes('--blank')
  const run='Word-'+profile+'-'+(selected||(live?'default':'W01'))+'-'+randomUUID().slice(0,10)
  const model=process.argv.includes('--word-mimo-pro')?'MiMo-V2.6-Pro':''
  if(model)assert.ok(live,'模型选择只用于真实写作')
  const args=['start',run,'--writer',live?'Word工作台-'+(model||'宿主默认模型'):'Word工作台-手工编辑',
    '--input',process.argv.includes('--attachments')?'attachment-drop':'inline',
    '--split',holdout?'holdout':'dev']
  if(!prompt&&process.argv.includes('--attachments'))args.push('--plain')
  if(prompt)args.push('--prompt-version',prompt)
  if(profile)args.push('--template',profile)
  if(!live||selected)args.push('--cases',live?selected:'W01')
  if(blank)args.push('--blank')
  const config=evaluate(...args)
  const id=live?config.cases[0]:'W01'
  const spec=config.template.desktop
  const master=join(office,config.template.file)
  const out=join(config.run_dir,'证据')
  const source=join(office,'.evidence',run+'-source.docx')
  const events={run,id,input:config.input,profile:config.template.profile,installerHash,live,blank,steps:[],files:[]}
  const turnTimeoutMs=Number(option('--word-turn-ms','450000'))
  assert.ok(Number.isSafeInteger(turnTimeoutMs)&&turnTimeoutMs>=30000&&turnTimeoutMs<=1200000,'非法的单轮等待时限')
  events.turnTimeoutMs=turnTimeoutMs
  events.elapsedMs={}
  const initial=config.seed_hash?join(out,'起稿.docx'):master
  await mkdir(join(office,'.evidence'),{recursive:true})
  console.log('Word acceptance',run)
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  const click=fileAction(page)
  const status=page.locator('.zx-status')
  const temps=[]
  const original=await sha(master)
  assert.equal(original,config.template.sha256)
  const initialHash=await sha(initial)
  const evidence=()=>writeFile(join(out,'工作台.json'),JSON.stringify(events,null,2)+'\n')
  async function checkpoint(step){
    events.steps.push(step)
    await evidence()
    console.log('Word',step)
  }
  // The paginated DOM includes footer digits between words and live TOC page
  // numbers. Read actual ProseMirror blocks, including every numeric cell.
  async function reportContent(){
    return editor.evaluate(e=>{
      const blocks=[]
      e.editor.state.doc.descendants(node=>{
        if(node.isTextblock)blocks.push([node.type.name,node.textContent])
        else if(/^docTable/.test(node.type.name))blocks.push([node.type.name,node.childCount])
      })
      if(!blocks.length)throw Error('未读到报告正文')
      return JSON.stringify(blocks)
    })
  }
  async function save(turn,reply){
    const name=run+'-'+turn+'.docx'
    const temp=join(office,'.evidence',name)
    temps.push(temp)
    const target=join(out,name)
    // Let automatic page-number and TOC updates finish before invoking the native picker.
    if(profile==='open-source-review')await settleReport(editor)
    await Promise.all([click('另存为'),nativePicker(temp)])
    const saveStart=performance.now()
    try{
      await status.getByText('未保存',{exact:true}).waitFor({state:'hidden',timeout:90000})
    }catch(error){
      const alerts=await frame.locator('[role=alert]:visible,[role=dialog]:visible,.toast:visible').allInnerTexts()
      events.saveFailure={turn,alerts:alerts.map(text=>text.slice(0,300)),status:(await status.innerText()).slice(0,300),
        fileCreated:await sha(temp).then(()=>true,()=>false)}
      throw error
    }finally{
      events.saveElapsedMs??={}
      events.saveElapsedMs[turn]=Math.round(performance.now()-saveStart)
    }
    await status.getByText(name,{exact:false}).first().waitFor({timeout:12000})
    await copyFile(temp,target)
    const hash=await sha(temp)
    assert.equal(await sha(target),hash)
    events.files.push({name,hash,turn,reply,tables:await editor.locator('table').count()})
    await checkpoint('saved-'+turn)
    return {target,temp,hash}
  }
  try{
    let saved
    if(!blank){
      await copyFile(initial,source)
      temps.push(source)
      await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(source)])
      await editor.getByText(config.template.title).first().waitFor()
      assert.equal(await editor.locator('table').count(),config.template.tables)
      await checkpoint('template-opened')
    }
    if(!live){
      const field=editor.getByText(spec.field,{exact:true}).first()
      await field.click()
      await page.keyboard.press('Home')
      await page.keyboard.press('Shift+End')
      await page.keyboard.insertText(spec.replacement)
      await editor.getByText(spec.replacement,{exact:true}).first().waitFor()
      await checkpoint('cell-edited')
      saved=await save(1)
      assert.equal(await sha(source),original)
    }else{
      if(blank){
        await createFile(page,'docs')
        await editor.waitFor()
        await checkpoint('blank-word-opened')
      }
      const composer=frame.locator('.ai-dock textarea:visible').first()
      const busy=frame.locator('html[data-zx-writing]')
      const answers=frame.locator('.ai-msg-assistant')
      if(model){
        const {selectWordTestModel}=await import('../../../scripts/model-test.mjs')
        await selectWordTestModel(frame,model)
        await checkpoint('model-'+model)
      }
      const attachments=process.argv.includes('--attachments')
      const materialFiles=new Map()
      events.input=attachments?'attachment-drop':'inline'
      if(attachments){
        const track=frame.locator('.ai-track-btn')
        if(await track.getAttribute('aria-pressed')==='true')await track.click()
        await editor.evaluate((_editor,{skill_marker,material_marker})=>{
          window.wordSuiteRequests=[]
          const stream=window.desktop.aiStream
          const active=new Map()
          window.desktop.onAiStream(chunk=>{
            const row=active.get(chunk.requestId)
            if(!row)return
            if(chunk.zxBatch)row.batches.push(chunk.zxBatch)
            if(chunk.type==='tool-call')row.calls++
            if(chunk.type==='done'||chunk.type==='error'){
              row.end=chunk.stopReason||chunk.type
              active.delete(chunk.requestId)
            }
          })
          window.desktop.aiStream=request=>{
            const messages=JSON.stringify(request.zxAssessment??request.messages)
            window.wordSuiteRequests.push({tools:request.tools?.map(t=>t.name),isolated:!!request.zxNoHistory,
              skill:!!skill_marker&&request.system?.includes(skill_marker),
              attached:!!material_marker&&messages.includes(material_marker)})
            const row=window.wordSuiteRequests.at(-1)
            Object.assign(row,{calls:0,batches:[]})
            active.set(request.requestId,row)
            return stream(request)
          }
        },spec)
      }
      for(let turn=1;;turn++){
        const task=evaluate('task',run,id)
        const readOnly=task.mode==='review'
        const partial=task.mode==='section'||task.mode==='row'
        const before=compact(await editor.innerText())
        const n=await answers.count()
        const action=readOnly?'只在对话中给出核稿意见。严禁改写文档。':
          partial?'只修改本轮指定区域。保留其他区域的占位符和全部内容。':
          blank&&turn===1?'调用 write_document 在空白文档中写入整稿，使用可编辑表格。':
          '在原有文档内完成本轮任务。'+spec.instruction+'不要另起一篇。'
        const msg=[
          action,task.instruction,
          ...(!readOnly&&!partial?['当前模板要求保留的标题如下。',...task.headings]:[]),
          task.request,...Object.values(task.materials),
        ].join('\n')
        if(attachments){
          for(const [key,text] of Object.entries(task.materials))materialFiles.set(key+'.txt',text)
          const cards=frame.locator('.ai-attachment-card')
          const add=[]
          for(const [name,text] of materialFiles){
            if(!await cards.filter({hasText:name}).count())add.push({name,text})
          }
          if(add.length){
            await composer.evaluate((el,files)=>{
              const dataTransfer=new DataTransfer()
              for(const {name,text} of files)dataTransfer.items.add(new File([text],name,{type:'text/plain'}))
              el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}))
            },add)
            for(const {name} of add)await cards.filter({hasText:name}).first().waitFor({timeout:12000})
          }
          await checkpoint('attachments-'+turn+'-'+materialFiles.size)
        }
        if(attachments)await editor.evaluate(()=>{window.wordSuiteRequests=[]})
        await composer.fill(attachments?(prompt?task.instruction+'\n':'')+task.request:msg)
        const started=performance.now()
        await composer.press('Enter')
        await checkpoint('sent-'+turn)
        await busy.waitFor({state:'attached',timeout:30000})
        try{
          await busy.waitFor({state:'detached',timeout:turnTimeoutMs})
        }finally{
          events.elapsedMs[turn]=Math.round(performance.now()-started)
          if(attachments){
            events.requests=await editor.evaluate(()=>window.wordSuiteRequests)
            events.perTurn??={}
            events.perTurn[turn]=events.requests
            await evidence()
            console.log('Model requests',events.requests?.slice(-3))
          }
        }
        await answers.nth(n).waitFor({state:'attached',timeout:12000})
        const reply=await answers.last().innerText()
        await writeFile(join(out,'助手回复-'+turn+'.txt'),reply)
        events.replyState=/^出错.*(?:超时|长时间无响应)/s.test(reply)?'timeout':/^出错/.test(reply)?'error':'answered'
        await writeFile(join(out,'编辑区-'+turn+'.txt'),await editor.innerText())
        if(attachments&&spec.material_marker&&Object.keys(task.materials).length){
          assert.ok(events.requests?.some(r=>r.attached),'当轮未观察到附件上下文')
          if(spec.attachment_tool){
            assert.ok(events.requests.some(r=>r.skill&&r.attached&&r.isolated),'专项技能或材料隔离未确认')
            if(!readOnly)assert.ok(events.requests.some(r=>r.tools?.includes(spec.attachment_tool)),'未观察到指定专项工具')
          }
        }
        const text=compact(await editor.innerText())
        events.replyCount=await answers.count()
        await checkpoint('reply-'+turn)
        assert.equal(events.replyState,'answered','模型响应失败，未进入评分')
        if(readOnly)assert.equal(text===before,true,'只读审阅改动了文档')
        const preserved=(readOnly||task.allow_unchanged)&&text===before
        assert.ok(text&&(text!==before||preserved),'编辑区无有效变化')
        assert.ok(text.includes(compact(config.template.title))||blank&&text.includes(compact(spec.blank_title??config.template.title)),'文档标题丢失')
        await checkpoint((preserved?'editor-preserved-':'editor-changed-')+turn)
        saved=await save(turn,reply)
        const result=evaluate('submit',run,id,saved.target)
        if(result.next==='review')break
      }
    }
    if(profile==='open-source-review')await settleReport(editor)
    const content=profile==='open-source-review'?await reportContent():null
    const body=compact(await editor.innerText())
    const tables=await editor.locator('table').count()
    await click('新建')
    await editor.waitFor()
    await editor.getByText(spec.anchor).first().waitFor({state:'detached'})
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(saved.temp)])
    await editor.getByText(spec.anchor).first().waitFor()
    if(profile==='open-source-review'){
      await editor.locator('table').nth(tables-1).waitFor({state:'attached',timeout:30000})
      await settleReport(editor)
      const reopened=compact(await editor.innerText())
      const after=await reportContent()
      events.renderedEqual=reopened===body
      events.contentHashes=[content,after].map(value=>createHash('sha256').update(value).digest('hex'))
      if(reopened!==body||content!==after){
        await writeFile(join(out,'重开前.txt'),body)
        await writeFile(join(out,'重开后.txt'),reopened)
      }
      assert.equal(content===after,true,'重开前后正文或表格不一致')
    }else assert.equal(compact(await editor.innerText())===body,true,'重开前后正文不一致')
    assert.equal(await editor.locator('table').count(),tables)
    assert.equal(await editor.evaluate(e=>e.isContentEditable),true)
    assert.equal(await sha(saved.temp),saved.hash)
    assert.equal(await sha(master),original)
    if(!blank)assert.equal(await sha(source),initialHash)
    events.originalHash=original
    await checkpoint('reopened-editable')
    if(live)assert.ok(blank?tables>=(spec.blank_min_tables??0):tables===config.template.tables,'保存文件表格缺失')
    else await editor.getByText(spec.replacement,{exact:true}).first().waitFor()
    events.completed=true
    await checkpoint('desktop-verified')
  }catch(error){
    events.completed=false
    events.error=error.name
    events.failedAfter=events.steps.at(-1)??'launch'
    await evidence()
    throw error
  }finally{
    for(const file of temps){
      assert.ok(basename(file).startsWith(run+'-'))
      await unlink(file).catch(err=>{if(err.code!=='ENOENT')throw err})
    }
  }
}
