import {createRequire} from 'node:module'
import type {safeStorage} from 'electron'

type KeyStore=Pick<typeof safeStorage,'encryptString'|'decryptString'>
const prefix=Buffer.from('ZXDP1')
// On first launch Chromium can defer the Local State write beyond our first
// SQLite commit. Windows DPAPI protects the individual AES keys immediately,
// without relying on that process's profile file being flushed on shutdown.
export function historyProtection(legacy:KeyStore,desktopManifest:string):KeyStore {
  if(process.platform!=='win32')return legacy
  const koffi=createRequire(desktopManifest)('koffi')
  if(koffi.version!=='3.1.1')throw Error('本地版本保护组件版本不匹配。')
  const crypt=koffi.load('Crypt32.dll')
  const kernel=koffi.load('Kernel32.dll')
  const blob=koffi.struct({size:'uint32_t',data:'void *'})
  const signature=[koffi.pointer(blob),'void *','void *','void *','void *','uint32_t',koffi.out(koffi.pointer(blob))]
  const protect=crypt.func('__stdcall','CryptProtectData','int',signature)
  const unprotect=crypt.func('__stdcall','CryptUnprotectData','int',signature)
  const release=kernel.func('__stdcall','LocalFree','void *',['void *'])
  function convert(input:Buffer,seal:boolean){
    const out:{size?:number;data?:unknown}={}
    // CRYPTPROTECT_UI_FORBIDDEN, never CRYPTPROTECT_LOCAL_MACHINE.
    const ok=(seal?protect:unprotect)({size:input.length,data:input},null,null,null,null,1,out)
    if(!ok||!out.data)throw Error('无法用当前 Windows 用户保护或读取版本密钥。')
    try{
      if(!out.size||out.size>65536)throw Error('无效的版本密钥。')
      // Electron disallows views backed by external native buffers.
      const bytes=koffi.decode(out.data,'uint8_t',out.size)
      try{return Buffer.from(bytes)}finally{
        bytes.fill(0)
        koffi.encode(out.data,'uint8_t',bytes,out.size)
      }
    }finally{release(out.data)}
  }
  return {
    encryptString(value:string){
      const bytes=Buffer.from(value)
      try{return Buffer.concat([prefix,convert(bytes,true)])}
      finally{bytes.fill(0)}
    },
    decryptString(value:Buffer){
      if(!value.subarray(0,prefix.length).equals(prefix))return legacy.decryptString(value)
      const bytes=convert(value.subarray(prefix.length),false)
      try{return bytes.toString('utf8')}finally{bytes.fill(0)}
    },
  }
}
