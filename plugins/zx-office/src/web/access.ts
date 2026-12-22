import {createHmac,timingSafeEqual} from 'node:crypto'

export const formats = {docs:'docx',sheets:'xlsx',slides:'pptx'} as const
export type Kind = keyof typeof formats

export function target(route:string,id:string|null) {
  if (!id || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(?:docx|xlsx|pptx)$/.test(id)) return null
  return Object.entries(formats).some(([kind,ext])=>route==='/'+kind+'/' && id.endsWith('.'+ext)) ? id : null
}

// The host issues grants only after checking workbench access. Only one engine
// process may use a signing key. Never return this key to either renderer.
export function grants(key:string,host:string) {
  const used=new Map<string,number>()
  return (token:string)=>{
    if (!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)) return false
    const [deadline,nonce,mac]=token.split('.')
    const now=Date.now(), end=Number(deadline)
    if (end<=now || end>now+60000 || used.has(nonce)) return false
    const expected=createHmac('sha256',key).update(host+'|'+deadline+'.'+nonce).digest()
    if (!timingSafeEqual(expected,Buffer.from(mac,'hex'))) return false
    for (const [id,time] of used) if (time<=now) used.delete(id)
    used.set(nonce,end)
    return true
  }
}
