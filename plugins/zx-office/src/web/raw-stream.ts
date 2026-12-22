import ZStream from 'pako/lib/zlib/zstream.js'
import {inflate,inflateEnd,inflateInit2} from 'pako/lib/zlib/inflate.js'

// pako is already pinned by the editor's JSZip. Use its zlib interface so
// zip-gate can cancel after each output block, even for a tiny input chunk.
function rawStream(){
  const stream=new ZStream()
  if(inflateInit2(stream,-15)!==0)throw Error('无法初始化解压。')
  const output=new TransformStream<Uint8Array,Uint8Array>()
  const writer=output.writable.getWriter()
  let finished=false
  const invalid=()=>new TypeError('无效的 DEFLATE 数据。')
  const writable=new WritableStream<BufferSource>({
    start(controller){
      void writer.closed.catch(reason=>controller.error(reason))
    },
    async write(input){
      try{
        if(!(ArrayBuffer.isView(input)||input instanceof ArrayBuffer))throw invalid()
        stream.input=ArrayBuffer.isView(input)
          ?new Uint8Array(input.buffer,input.byteOffset,input.byteLength).slice()
          :new Uint8Array(input.slice(0))
        stream.next_in=0
        stream.avail_in=stream.input.length
        let drain=false
        while(stream.avail_in>0||drain){
          if(finished)throw invalid()
          stream.output=new Uint8Array(32768)
          stream.next_out=0
          stream.avail_out=stream.output.length
          const before=stream.avail_in
          const status=inflate(stream,0)
          if(status===-5&&before===0&&stream.next_out===0)break
          if(status!==0&&status!==1)throw invalid()
          drain=status===0&&stream.avail_out===0
          finished=status===1
          if(stream.next_out)await writer.write(stream.output.subarray(0,stream.next_out))
          else if(before===stream.avail_in&&!finished)throw invalid()
        }
      }catch(error){
        await writer.abort(error)
        throw error
      }
    },
    async close(){
      inflateEnd(stream)
      if(!finished){
        const error=invalid()
        await writer.abort(error)
        throw error
      }
      await writer.close()
    },
    abort(reason){return writer.abort(reason)}
  })
  return {readable:output.readable,writable}
}

const nativeStream=globalThis.DecompressionStream
if(nativeStream){
  try{new nativeStream('deflate-raw')}
  catch{
    globalThis.DecompressionStream=new Proxy(nativeStream,{
      construct(target,args,newTarget){
        return args[0]==='deflate-raw'?rawStream():Reflect.construct(target,args,newTarget)
      }
    })
  }
}
