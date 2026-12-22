import {liveWriteStream} from './live-write.mjs'
import assert from 'node:assert/strict'
import {mountOfficeTestHost} from '../scripts/slides-actions-test.mjs'

// The default live check sends only a synthetic short sentence. The separate
// write check uses the stricter projection in live-write.mjs.
export async function useLiveModel(services,mode='live',report){
  const host=await mountOfficeTestHost()
  const llm=host.get('llm')
  const write=mode==='write'?liveWriteStream(llm,report):null
  const sent=new Set()
  services.agentDefaultModel=host.get('agentDefaultModel')
  services.llm=new Proxy(llm,{
    get(target,name){
      if(name==='stream'&&write)return write
      if(name==='stream')return input=>{
        const block=input.messages[0]?.content[0]
        const text=block?.text
        const match=typeof text==='string'&&/^Reply with OfficeSample(docs|sheets|slides)[0-9]{6}$/.exec(text)
        if(!match||sent.has(match[1])||input.messages.length!==1||input.messages[0].role!=='user'||
          input.messages[0].content.length!==1||block.type!=='text'||input.tools?.length||
          input.system!=='Return the exact string requested, nothing else.\n只使用提供的本地编辑工具。禁止网页检索、远程图片、外链和云端媒体操作。')
          throw Error('本轮仅允许合成短句。')
        assert.equal(input.provider,'mimo-token-plan')
        assert.equal(input.model,'mimo-v2.6-flash')
        sent.add(match[1])
        return target.stream(input)
      }
      const value=target[name]
      return typeof value==='function'?value.bind(target):value
    }
  })
  return ()=>host.close()
}
