// Transport-only stand-ins used when compiling Web DSH's actual model
// controller for offline tests. Provider enumeration runs in upstream code.
export const Remote=()=>undefined
export class RemoteError extends Error {}
export class TypertRemoteService {
  constructor(ctx,name){this.ctx=ctx;ctx[name]=this}
}
export const brandString=value=>value
export function credentialRef(){throw Error('离线测试禁止访问凭据')}
