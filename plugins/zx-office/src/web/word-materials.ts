export function materialAllowed(hosted:boolean,setting:string|undefined){
  return hosted&&setting==='1'
}

// Only the display name of the approved working copy enters the page.
// No native path or user-supplied HTML goes in the editor URL.
export function materialIdentity(kind:string,allowed:boolean,requested:string|null,name:string){
  if(requested===null)return ''
  if(kind!=='docs'||!allowed||requested!=='1')throw Error('未启用写作附件。')
  const encoded=encodeURIComponent(name)
  browserTarget(encoded)
  return encoded
}

export function browserTarget(encoded:string){
  const name=decodeURIComponent(encoded)
  if(name.length>160||/[\\/\x00-\x1f]/.test(name)||!/^.+\.docx$/i.test(name))
    throw Error('请重新打开目标文档。')
  return name
}
