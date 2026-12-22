import {previewPath} from './catalog.ts'
import {lstat} from 'node:fs/promises'
import type {Entry,ZipFile} from 'yauzl'

// Independent of all three renderers. Only load bounded text parts, never embedded
// files, macros, images, relationships to remote resources or password data.
export async function previewParts(profile:string,file:Parameters<typeof previewPath>[1],zip:typeof import('yauzl')){
  const path=previewPath(profile,file)
  const info=await lstat(path)
  if(!info.isFile()||info.size>64*1024*1024)throw Error('文件太大或不是普通文件，无法只读预览。')
  return readParts(path,file.kind,zip)
}

export async function previewBytes(bytes:Buffer,kind:Kind,zip:typeof import('yauzl')){
  if(bytes.length>64*1024*1024)throw Error('文件太大，无法只读预览。')
  return readParts(bytes,kind,zip)
}

type Kind='docs'|'sheets'|'slides'
async function readParts(source:string|Buffer,kind:Kind,zip:typeof import('yauzl')){
  const pattern=({docs:/^word\/document\.xml$/,slides:/^ppt\/slides\/slide\d+\.xml$/,
    sheets:/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/})[kind]
  const problem=Error('无法只读预览。文件可能已加密、损坏或超出预览限制。')
  const archive=await new Promise<ZipFile>((resolve,reject)=>{
    const opened=(error:Error|null,book?:ZipFile)=>error||!book?reject(problem):resolve(book)
    if(typeof source==='string')zip.open(source,{lazyEntries:true,autoClose:false},opened)
    else zip.fromBuffer(source,{lazyEntries:true},opened)
  })
  const parts:{name:string;xml:string}[]=[]
  let remaining=4*1024*1024
  try{
    if(archive.entryCount>10000)throw problem
    await new Promise<void>((resolve,reject)=>{
      archive.on('error',()=>reject(problem))
      archive.on('end',resolve)
      archive.on('entry',(entry:Entry)=>{
        if(!pattern.test(entry.fileName))return archive.readEntry()
        if(parts.length>=100||entry.isEncrypted()||entry.uncompressedSize>remaining)return reject(problem)
        archive.openReadStream(entry,(err,stream)=>{
          if(err||!stream)return reject(problem)
          const chunks:Buffer[]=[]
          stream.on('error',()=>reject(problem))
          stream.on('data',(chunk:Buffer)=>{
            remaining-=chunk.length
            if(remaining<0){stream.destroy();reject(problem);return}
            chunks.push(chunk)
          })
          stream.on('end',()=>{
            const xml=Buffer.concat(chunks).toString('utf8')
            if(/<!DOCTYPE|<!ENTITY/i.test(xml))return reject(problem)
            parts.push({name:entry.fileName,xml})
            archive.readEntry()
          })
        })
      })
      archive.readEntry()
    })
    if(!parts.length)throw problem
    return parts.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
  }finally{archive.close()}
}
