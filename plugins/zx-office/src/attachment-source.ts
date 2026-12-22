import {open,stat as fileStat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {limits} from './word-material-limits.ts'

export async function readSourceBytes(path:string,target?:string){
  const fd=await open(path,'r')
  try{
    const stat=await fd.stat({bigint:true})
    if(!stat.isFile()||!stat.ino||stat.nlink!==1n||stat.size>BigInt(limits.bytes)||stat.size<1n)throw Error('附件不可用。')
    if(target){
      const active=await fileStat(target,{bigint:true})
      if(active.dev===stat.dev&&active.ino===stat.ino)throw Error('不能引用本文。')
    }
    const data=Buffer.alloc(Number(stat.size)+1)
    let offset=0
    while(offset<data.length){
      const {bytesRead}=await fd.read(data,offset,data.length-offset,offset)
      if(!bytesRead)break
      offset+=bytesRead
    }
    if(offset!==Number(stat.size))throw Error('文件正在变化。')
    const bytes=data.subarray(0,offset)
    return {bytes,identity:[stat.dev,stat.ino,stat.birthtimeNs].join('-'),digest:createHash('sha256').update(bytes).digest('hex')}
  }finally{await fd.close()}
}
