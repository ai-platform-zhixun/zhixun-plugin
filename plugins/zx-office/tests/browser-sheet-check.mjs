import {rawPrelude} from '../scripts/raw-stream.mjs'
import {disableRawStream,verifyStream} from './zip-stream.mjs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {kw,requireKw} from '../scripts/dev-paths.mjs'
import {inputs} from './sheet-sample.mjs'

const files=Object.fromEntries(Object.entries(inputs()).map(([k,b])=>[k,[...b]]))
const archive=Buffer.from(requireKw('fflate').zipSync({'sample.txt':new Uint8Array(1048576).fill(65)}))
const directory=archive.readUInt32LE(archive.length-6)
assert.equal(archive.readUInt32LE(directory),0x02014b50)
files.full=[...archive]
archive.writeUInt32LE(1,22)
archive.writeUInt32LE(1,directory+24)
files.under=[...archive]
const root=resolve(import.meta.dirname,'..')
const result=requireKw('esbuild').buildSync({
  absWorkingDir:root,stdin:{resolveDir:root,contents:"export {LocalSheets} from './src/web/sheet-materials.ts';export {assertZipInflatesWithinLimits} from '@genoffice/zip-gate'"},globalName:'reader',platform:'browser',
  format:'iife',bundle:true,write:false,target:'chrome86',nodePaths:[resolve(kw,'node_modules')],
  alias:{'zx:sheetjs':fileURLToPath(new URL('../../../../zhixun-web/zhixun/node_modules/xlsx/xlsx.mjs',import.meta.url))}
})
const browser=await requireKw('playwright').chromium.launch({
  executablePath:process.env.ZX_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true
})
try{
  for(const legacy of [false,true]){
    const page=await browser.newPage()
    await page.route('https://sheet.test/',route=>route.fulfill({contentType:'text/html',body:'<html></html>'}))
    await page.goto('https://sheet.test/')
    const requests=[]
    page.on('request',r=>requests.push(r.resourceType()))
    page.on('pageerror',e=>requests.push(e.message.slice(0,110)))
    if(legacy)await page.evaluate(disableRawStream)
    await page.evaluate(()=>{window.beforeStream=window.DecompressionStream})
    await page.addScriptTag({content:rawPrelude()})
    await verifyStream(page,legacy)
    await page.addScriptTag({content:result.outputFiles[0].text})
    const checks=await page.evaluate(async data=>{
      const {LocalSheets}=window.reader
      const browser=new LocalSheets('目标.xlsx')
      const workbook=(k,name=k+'.xlsx')=>new File([new Uint8Array(data[k])],name)
      const denied=async run=>{try{await run();return false}catch{return true}}
      const checks={}
      const guard=(key,maxPartBytes)=>window.reader.assertZipInflatesWithinLimits(
        new Uint8Array(data[key]),{maxParts:1,maxPartBytes,maxTotalBytes:1048576})
      await guard('full',1048576)
      checks.claimedLimit=await denied(()=>guard('full',80000))
      checks.inflatedLimit=await guard('under',80000).then(()=>false,e=>e.message.includes('inflates past'))
      checks.target=await denied(()=>browser.add([workbook('primary','目标.xlsx')]))
      checks.bad=await denied(()=>browser.add([workbook('primary'),workbook('bad')]))
      checks.volatile=await denied(()=>browser.add([workbook('volatile')]))
      checks.external=await denied(()=>browser.add([workbook('external')]))
      checks.hidden=await denied(()=>browser.add([workbook('hidden')]))
      checks.corrupt=await denied(()=>browser.add([new File(['not an archive'],'破损.xlsx')]))
      const cards=await browser.add([workbook('primary'),workbook('revised'),workbook('primary','copy.xlsx')])
      const paths=cards.map(card=>card.path)
      checks.count=cards.length===2
      const books=browser.open(paths)
      const first=books[0].sheets[0].local
      checks.cache=first.matrix[1][1].v===21&&first.formulaCount===1&&!JSON.stringify(first).includes('7031')
      checks.identifier=first.matrix[1][0].v==='001'
      checks.noPath=await denied(()=>browser.open(['primary.xlsx']))
      checks.text=browser.read(paths[0],0,1000).text.includes('001\t21')
      browser.remove(paths[0])
      checks.removed=await denied(()=>browser.open(paths))
      const [card]=await browser.add([workbook('cross')])
      checks.cross=browser.open([card.path])[0].sheets[0].local.matrix[1][1].v===25
      const [sum]=await browser.add([workbook('sum')])
      checks.sum=browser.open([sum.path])[0].sheets[0].local.matrix[1][1].v===25
      checks.unknown=await denied(()=>browser.open(['local-sheet:random']))
      checks.negativeOffset=await denied(()=>browser.read(sum.path,-1,24000))
      const pending=browser.add([workbook('primary')])
      browser.clear()
      checks.clear=!(await pending).length&&await denied(()=>browser.open([card.path]))
      const [csv]=await browser.add([new File(['姓名,编号\n甲,001'], '数据.csv')])
      checks.csv=browser.open([csv.path])[0].sheets[0].local.matrix[1][1].v==='001'
      const [tsv]=await browser.add([new File(['编号\t数量\nA001\t3'],'记录.tsv')])
      checks.tsv=browser.open([tsv.path])[0].sheets[0].local.matrix[1][0].v==='A001'
      checks.size=await denied(()=>browser.add([new File(['x'.repeat(9*1024*1024)],'too-big.csv')]))
      checks.countLimit=await denied(()=>browser.add(Array.from({length:21},(_,i)=>new File([String(i)],i+'.tsv'))))
      return checks
    },files)
    assert.deepEqual(requests,[])
    console.log('Chrome',browser.version(),checks)
    for(const [key,ok] of Object.entries(checks))assert.equal(ok,true,key)
    await page.close()
  }
}finally{await browser.close()}
