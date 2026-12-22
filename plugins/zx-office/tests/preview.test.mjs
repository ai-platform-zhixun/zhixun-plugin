import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OfficeService } from '../dist/index.js'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
test('refuse foreign origins before starting a local engine',()=>{
  const service=new OfficeService('unused')
  for(const origin of ['https://example.org','http://127.0.0.1.example.org:3000','http://localhost:3000/path','null']){
    assert.throws(()=>service.start(origin),/本机预览/)
  }
  service.close()
  assert.throws(()=>service.start('http://127.0.0.1:9000'),/本机预览/)
})
test('embedded renderer refuses stale or repeated revisions without MCP', {timeout:90000},()=>{
  const output=execFileSync(process.execPath,[resolve(import.meta.dirname,'../scripts/probe.mjs')],{encoding:'utf8',timeout:80000})
  assert.match(output,/PASS: unsaved read/)
})
