import {requireKw} from './dev-paths.mjs'
import assert from 'node:assert/strict'
import {copyFile,mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

const zip=requireKw('jszip')

// Synthetic native file logs exercise the cold path without depending on a recent-files entry.
export async function historyExamples(profile,out){
  const projects=join(profile,'projects')
  const index=join(projects,'index.json')
  const state=JSON.parse(await readFile(index,'utf8').catch(()=> '{"projects":[],"fileMap":{},"chatIdByPath":{}}'))
  state.chatIdByPath??={}
  const samples=await readdir(out)
  const examples=[]
  for(const [kind,label,pattern,name,question,answer] of [
    ['sheets','Excel',/^orders-\d+\.xlsx$/,'合成库存.xlsx','复核青松库存','合成库存答复'],
    ['slides','PPT',/^slides-\d+\.pptx$/,'合成演示.pptx','汇报海棠进展','合成演示答复'],
  ]){
    let sample
    const part=kind==='sheets'?'xl/worksheets/sheet1.xml':'ppt/notesSlides/notesSlide1.xml'
    for(const file of samples.filter(file=>pattern.test(file)).sort().reverse()){
      const archive=await zip.loadAsync(await readFile(join(out,file)))
      const xml=await archive.file(part)?.async('string')
      if(xml?.includes(kind==='sheets'?'ZX-101':'ZX-MANUAL-01')){sample=file;break}
    }
    assert.ok(sample,'Missing native synthetic '+label+' test sample')
    const path=join(profile,name)
    await copyFile(join(out,sample),path)
    const id=randomUUID()
    const dir=join(projects,'default','chats')
    await mkdir(dir,{recursive:true})
    state.fileMap[path]='default'
    state.chatIdByPath[path]=id
    await writeFile(join(dir,id+'.jsonl'),[question,answer].map((text,seq)=>JSON.stringify({
      text,seq:seq+1,role:seq?'assistant':'user',ts:new Date().toISOString(),
    })).join('\n')+'\n')
    examples.push({kind,label,question,answer,name})
  }
  await writeFile(index,JSON.stringify(state))
  return examples
}

export async function verifyFileHistory(page,profile,out){
  const examples=await historyExamples(profile,out)
  for(const {kind,label,question,answer,name} of examples){
    const hits=await page.evaluate(query=>window.historyProvider.search(query,new AbortController().signal,20),answer)
    assert.equal(hits.length,1)
    assert.equal(hits[0].context,label+' · '+name)
    await page.evaluate(key=>window.historyProvider.open(key),hits[0].key)
    const frame=page.frameLocator('.zx-'+kind+'-frame:visible')
    await frame.getByText(question,{exact:true}).first().waitFor()
    await frame.getByText(answer,{exact:true}).first().waitFor()
    await page.locator('.zx-book-title').filter({hasText:name}).waitFor()
    console.log('PASS',label,'search by reply opened the bound file and restored both turns')
  }
}
