import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

const titles=new Map([
  ['docs',['GenOffice Docs','智询文档']],
  ['sheets',['GenOffice Sheets','智询表格']],
  ['slides',['GenOffice Slides','智询演示']],
  ['shell',['GenOffice','智询']],
])

export function brandWordTitle(source){
  const [from,to]=titles.get('docs')
  const prefix="document.title = doc ? doc.fileName : "
  const hook=prefix+"'"+from+"'"
  if(source.split(hook).length!==2)throw Error('Unexpected Word empty-state title')
  return source.replace(hook,prefix+"'"+to+"'")
}

export function brandPage(app,html){
  const [original,title]=titles.get(app)
  const tag='<title>'+original+'</title>'
  if(html.split(tag).length!==2||html.split('<title>').length!==2)throw Error('Unexpected Office page title in '+app)
  return html.replace(tag,'<title>'+title+'</title>')
}

// The public plugin must work without a desktop checkout or network access.
export function verifyOfficeMark(client){
  const image=readFileSync(new URL('../src/assets/brand.png',import.meta.url))
  if(createHash('sha256').update(image).digest('hex')!=='737f558a8ffeac9d1e6364a817db323a55cb1336324f80e8f1e65162b44271be')
    throw Error('Unapproved Zhixun mark in src/assets/brand.png')
  if(!client.includes('data:image/png;base64,'+image.toString('base64')))
    throw Error('Missing Zhixun mark in the Office client')
}
