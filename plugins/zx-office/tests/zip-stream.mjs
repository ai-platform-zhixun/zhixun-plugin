import {deflateRawSync} from 'node:zlib'
import assert from 'node:assert/strict'

export function disableRawStream(){
  const native=window.DecompressionStream
  window.DecompressionStream=new Proxy(native,{construct(target,args){
    if(args[0]==='deflate-raw')throw new TypeError('Unsupported compression format')
    return Reflect.construct(target,args)
  }})
}

export async function verifyStream(page,legacy){
  const raw=deflateRawSync(Buffer.alloc(1024*1024,65))
  const checks=await page.evaluate(async({bytes,legacy})=>{
    const compressed=new Uint8Array(bytes)
    const read=async(chunks,cancel=false)=>{
      const input=new ReadableStream({start(c){for(const chunk of chunks)c.enqueue(chunk);c.close()}})
      const reader=input.pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      let size=0
      for(;;){
        const {value,done}=await reader.read()
        if(done)return size
        if(value.some(b=>b!==65))throw Error('data mismatch')
        size+=value.length
        if(cancel){await reader.cancel();return size}
      }
    }
    const rejects=chunks=>read(chunks).then(()=>false,()=>true)
    const first=await read([compressed],true)
    return {
      split:await read([compressed.slice(0,1),compressed.slice(1,20),compressed.slice(20)])===1048576,
      cancel:first>0&&(!legacy||first<=32768),
      truncated:await rejects([compressed.slice(0,-1)]),
      trailing:await rejects([new Uint8Array([...compressed,1])]),
      extra:await rejects([compressed,new Uint8Array([1])]),
      empty:await rejects([]),
      gzip:new DecompressionStream('gzip').readable instanceof ReadableStream,
      identity:legacy||window.beforeStream===window.DecompressionStream
    }
  },{bytes:[...raw],legacy})
  for(const [name,ok] of Object.entries(checks))assert.equal(ok,true,name)
  console.log('PASS deflate-raw',legacy?'fallback':'native',Object.keys(checks).length)
}
