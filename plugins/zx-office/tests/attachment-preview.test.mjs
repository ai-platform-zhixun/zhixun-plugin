import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {previewContent} from '../src/attachment-preview.ts'
import {renderAttachment} from '../src/attachment-render.ts'

test('history needs a live matching grant and verified bytes, never a filename or path fallback',async()=>{
  const data=new TextEncoder().encode('内容相同的写作原件').buffer
  const digest=createHash('sha256').update(new Uint8Array(data)).digest('hex')
  const card={name:'通知.docx',path:'word:'+digest,ext:'docx'}
  const source={name:card.name,digest}
  const read=async()=>data
  assert.deepEqual(await previewContent(card,[source],read),{data})
  await assert.rejects(previewContent(card,[{...source,digest:'b'.repeat(64)}],read),/重新添加/)
  await assert.rejects(previewContent({...card,path:'sent:0'},[source],read),/重新添加/)
  await assert.rejects(previewContent(card,[source],async()=>new ArrayBuffer(1)),/已变化/)
})

test('binary attachments require an actual ticket, not a native path or text extract',async()=>{
  const card={name:'预算.pdf',path:'D:/personal/预算.pdf',ext:'pdf'}
  const data=new ArrayBuffer(3)
  await assert.rejects(previewContent(card,[],null))
  assert.deepEqual(await previewContent({...card,zxPreviewTicket:'chosen'},[],null,undefined,async ticket=>{
    assert.equal(ticket,'chosen')
    return data
  }),{data})
  assert.deepEqual(await previewContent({...card,ext:'png'},[],null,'data:image/png;base64,YQ=='),{image:'data:image/png;base64,YQ=='})
})

test('OfficeKit receives the original bytes only after admission, never a user-provided path',async()=>{
  const input={extension:'docx',content:'YWJj',path:'D:/personal/user.docx'}
  let calls=0
  const kit={async convert({source,extension},signal){
    calls++
    assert.equal(extension,'docx')
    assert.doesNotMatch(JSON.stringify(source),/personal/)
    await assert.rejects(source.read(signal,2))
    assert.deepEqual((await source.read(signal,3)).bytes,Buffer.from('abc'))
    return {pdf:Buffer.from('pdf'),missingFonts:['示例字形']}
  }}
  const signal=new AbortController().signal
  for(const invalid of [{extension:'exe'}, {content:''}, {content:'YWJj'.repeat(1400000)}, {content:input.path}])
    await assert.rejects(renderAttachment(kit,{...input,...invalid},signal))
  assert.deepEqual(await renderAttachment(kit,input,signal),{pdf:'cGRm',missingFonts:['示例字形']})
  assert.equal(calls,1)
})
