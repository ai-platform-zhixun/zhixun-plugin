import {createHash,randomBytes} from 'node:crypto'
import {lstat,mkdir,readFile,realpath,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join,basename,dirname} from 'node:path'
import {grantHistory} from './catalog.ts'

const blankHash='6208b26951d69f975c27ae7bbe557c4bf3d9c607913a674d5c96be30b2ea79d9'
const name='证券公司人力资源季度报告.docx'
const problem='请检查本机季度报告模板及文件位置。'
async function regular(home:string,file:string,max:number){
 const item=await lstat(file)
 if(!item.isFile()||item.size>max||await realpath(file)!==join(await realpath(home),file.slice(home.length+1)))throw Error(problem)
 return readFile(file)
}

export async function quarterlyMaster(home:string){
 const library=join(home,'.zhixun','templates','hr-quarterly')
 const source=await regular(home,join(library,'template.docx'),1024*1024).catch(()=>null)
 if(!source||createHash('sha256').update(source).digest('hex')!==blankHash)return null
 const pages=await Promise.all([1,2,3,4].map(async page=>{
   const png=await regular(home,join(library,'page-'+page+'.png'),1024*1024)
   if(png.length<8||png.readUInt32BE(0)!==0x89504e47)throw Error(problem)
   return 'data:image/png;base64,'+png.toString('base64')
 }))
 return {pages,source}
}

/** Only a preinstalled local master or a host-issued report ID can be opened.
 * Never pass an incoming path, bytes or editor commands to the native picker. */
export async function quarterlyRequest(profile:string,input:{op:string;id?:unknown},home=homedir()){
 const library=join(home,'.zhixun','templates','hr-quarterly')
 const output=join(home,'Documents','智询','人力数据报送')
 const {op,id}=input
 let file:string
 if(op==='quarterlyOpen'){
  if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw Error('无效的季度报告编号。')
  file=join(output,id,name)
  const content=await regular(home,file,8*1024*1024)
  if(content.length<4||content.readUInt32LE(0)!==0x04034b50)throw Error(problem)
 }else{
  if(op!=='quarterlyBlank'&&op!=='quarterlyTemplate')throw Error(problem)
  const source=await regular(home,join(library,'template.docx'),1024*1024).catch(()=>null)
  if(!source||createHash('sha256').update(source).digest('hex')!==blankHash){
   if(op==='quarterlyTemplate')return null
   throw Error(problem)
  }
  if(op==='quarterlyTemplate'){
   return Promise.all([1,2,3,4].map(async page=>{
    const png=await regular(home,join(library,'page-'+page+'.png'),1024*1024)
    if(png.readUInt32BE(0)!==0x89504e47)throw Error(problem)
    return 'data:image/png;base64,'+png.toString('base64')
   }))
  }
  const folder=join(output,randomBytes(16).toString('hex'))
  await mkdir(folder,{recursive:true})
  if(await realpath(folder)!==join(await realpath(home),folder.slice(home.length+1)))throw Error(problem)
  file=join(folder,'证券公司人力资源季度报告（空白副本）.docx')
  await writeFile(file,source,{flag:'wx',flush:true})
 }
 const key=grantHistory(profile,'docs',file)
 return {kind:'docs',folder:dirname(file),name:basename(file),key,recovery:false}
}
