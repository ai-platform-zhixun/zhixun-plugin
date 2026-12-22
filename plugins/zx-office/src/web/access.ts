import {createHmac,timingSafeEqual} from 'node:crypto'

export const formats = {docs:'docx',sheets:'xlsx',slides:'pptx'} as const
export type Kind = keyof typeof formats

export function target(route:string,id:string|null) {
  if (!id || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(?:docx|xlsx|pptx)$/.test(id)) return null
  return Object.entries(formats).some(([kind,ext])=>route==='/'+kind+'/' && id.endsWith('.'+ext)) ? id : null
}

// The host issues grants only after checking workbench access. Only one engine
// process may use a signing key. Never return this key to either renderer.
export function grants(key:string,host:string,editor:string){
  // Clocks on the issuing host and Linux can differ. Allow bounded skew
  // only on future timestamps, never after the signed expiration.
  const maxFuture=30000+5000
  const used=new Map<string,number>(),revoked=new Map<string,number>()
  function checked(token:string,action:'open'|'release'){
    const parts=token.split('.')
    if(parts.shift()!==action||parts.length!==(action==='open'?5:4))return
    const deadline=action==='open'?Number(parts.shift()):Number(parts[1])
    const [accessId,expiry,nonce,mac]=parts
    const now=Date.now(),expiresAt=Number(expiry)
    if(!Number.isSafeInteger(deadline)||deadline<=now||deadline>now+maxFuture||
      !Number.isSafeInteger(expiresAt)||expiresAt<deadline||expiresAt>now+8*3600000+5000||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(accessId)||
      !/^[a-f0-9]{32}$/.test(nonce)||!/^[a-f0-9]{64}$/.test(mac))return
    const data=token.slice(0,token.lastIndexOf('.'))
    const expected=createHmac('sha256',key).update(host+'|'+editor+'|'+data).digest()
    if(!timingSafeEqual(expected,Buffer.from(mac,'hex')))return
    for(const entries of [used,revoked])for(const [id,time] of entries)if(time<=now)entries.delete(id)
    return {accessId,expiresAt,deadline,nonce}
  }
  return {
    exchange(token:string){
      const grant=checked(token,'open')
      if(!grant||used.has(grant.nonce)||revoked.has(grant.accessId))return false
      used.set(grant.nonce,grant.deadline)
      return {accessId:grant.accessId,expiresAt:grant.expiresAt}
    },
    revoke(token:string){
      const grant=checked(token,'release')
      if(!grant)return false
      // The main site has stopped issuing tickets. Block every unspent ticket.
      revoked.set(grant.accessId,Date.now()+maxFuture)
      return grant.accessId
    }
  }
}
