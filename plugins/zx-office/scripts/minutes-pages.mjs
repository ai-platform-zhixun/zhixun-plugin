import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {version} from './version.mjs'

// Pair the UI with the exact bytes that the editor uses, including local-only builds.
const digest=file=>createHash('sha256').update(readFileSync(new URL(file,import.meta.url))).digest('hex')
const assets='../src/skills/committee-minutes/assets/'
const sha=digest('../runtime/native-brand-'+version+'/docs/committee-minutes.docx')
const folder=sha===digest(assets+'template.docx')?assets:'../.evidence/'
if(folder!==assets&&sha!==digest(folder+'committee-minutes.docx'))throw Error('纪要母版与编辑器版本不一致')
const pages=[1,2].map(i=>{
  const path=new URL(folder+sha+'-'+i+'.png',import.meta.url)
  return 'data:image/png;base64,'+readFileSync(path).toString('base64')
})
const review='../src/templates/open-source-review/'
const reviewSha=digest('../runtime/native-brand-'+version+'/docs/open-source-review.docx')
const reviewFolder=reviewSha===digest(review+'template.docx')?review:'../.evidence/'
if(reviewFolder!==review&&reviewSha!==digest(reviewFolder+'open-source-review.docx'))throw Error('开源评估母版与编辑器版本不一致')
const reviewPages=Array.from({length:9},(_,i)=>{
  const path=new URL(reviewFolder+reviewSha+'-'+(i+1)+'.png',import.meta.url)
  return 'data:image/png;base64,'+readFileSync(path).toString('base64')
})
export const minutesPages={__ZX_MINUTES_PAGES__:JSON.stringify(pages),__ZX_REVIEW_PAGES__:JSON.stringify(reviewPages)}
