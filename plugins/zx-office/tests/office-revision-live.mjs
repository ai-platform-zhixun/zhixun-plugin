import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mountOfficeTestHost} from '../scripts/slides-actions-test.mjs'

// Preload before home-test starts any renderer. The renderer can request only
// the two fixed synthetic stages, never submit document content or prompts.
assert.ok(process.argv.includes('--revision-live'))
const key=process.env.MIMO_API_KEY
assert.ok(key)
delete process.env.MIMO_API_KEY
let stage=0
export async function revisionStep(detail){
  const read=stage===0
  assert.ok(stage<2&&detail===!read)
  stage++
  const tool={name:'read_revisions',description:'读取文档待处理的修订，包含作者、日期和变更内容。',parameters:{type:'object',properties:{},additionalProperties:false}}
  const text=read?'总结文档中所有待处理的修订，说明增删数量、作者、日期、block 索引和风险。只做总结，不要修改文档，也不要接受或拒绝任何修订。':
    '合成修订清单共两条，均为 block 0。测试甲在 2026-01-10 删除“三天”，测试乙在 2026-01-12 插入“五天”。只总结修订。说明插入删除数量、作者、日期范围、block 索引、修改前后的原文和风险。'
  process.env.MIMO_API_KEY=key
  let host
  try{
    host=await mountOfficeTestHost()
    const selection=host.get('agentDefaultModel').currentSelection()
    const request={...selection,signal:AbortSignal.timeout(60000),maxTokens:1600,tools:read?[tool]:[],
      system:read?'只读分析前必须使用 read_revisions 获取明细。':'你是只读文档审阅助手。请用中文回答。',
      messages:[{id:randomUUID(),role:'user',source:{kind:'user'},content:[{type:'text',text}]}]}
    let answer='',called=false
    for await(const event of host.get('llm').stream(request)){
      if(event.type==='finish'&&event.reason.kind==='error')throw Error('Synthetic revision model request failed')
      if(event.type!=='block-end')continue
      if(event.block.type==='text')answer+=event.block.text
      if(event.block.type==='tool-call'){
        assert.ok(read&&!called&&event.block.name===tool.name)
        assert.deepEqual(JSON.parse(event.block.arguments),{})
        called=true
      }
    }
    if(read){
      assert.ok(called,'Missing read_revisions call')
      return {name:tool.name,input:{}}
    }
    assert.ok(['测试甲','测试乙','三天','五天'].every(s=>answer.includes(s)),'Missing revision facts')
    return {answer}
  }finally{
    delete process.env.MIMO_API_KEY
    await host?.close()
  }
}
