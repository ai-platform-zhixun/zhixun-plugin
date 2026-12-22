import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {deflateRawSync} from 'node:zlib'
import {rawPrelude} from '../scripts/raw-stream.mjs'

function fallback(){
  class WithoutRaw extends DecompressionStream {
    constructor(format){
      if(format==='deflate-raw')throw new TypeError('Unsupported compression format')
      super(format)
    }
  }
  const context={DecompressionStream:WithoutRaw,TransformStream,WritableStream,ArrayBuffer,Uint8Array}
  runInNewContext(rawPrelude(),context)
  assert.notEqual(context.DecompressionStream,WithoutRaw)
  return context.DecompressionStream
}

async function decode(Stream,bytes,step){
  let offset=0
  const source=new ReadableStream({pull(c){
    if(offset>=bytes.length)return c.close()
    c.enqueue(bytes.subarray(offset,offset+step))
    offset+=step
  }})
  const output=source.pipeThrough(new Stream('deflate-raw'))
  return Buffer.from(await new Response(output).arrayBuffer())
}

test('raw DEFLATE fallback matches zlib at output and input block boundaries',async()=>{
  const Stream=fallback()
  for(const size of [0,1,32767,32768,32769,65535,65536,65537,131072]){
    const input=Buffer.alloc(size)
    for(let i=0;i<size;i++)input[i]=(i*37+(i>>7))&255
    for(const level of [0,1,9]){
      const encoded=deflateRawSync(input,{level})
      const step=level===0?65536:17
      assert.deepEqual(await decode(Stream,encoded,step),input)
    }
  }
})
test('raw DEFLATE fallback rejects truncated, malformed and trailing data',async()=>{
  const Stream=fallback()
  const bytes=deflateRawSync(Buffer.alloc(65536,7))
  for(const bad of [Buffer.alloc(0),Buffer.from([255]),bytes.subarray(0,-1),Buffer.concat([bytes,bytes])]){
    await assert.rejects(decode(Stream,bad,1),/DEFLATE/)
  }
})
