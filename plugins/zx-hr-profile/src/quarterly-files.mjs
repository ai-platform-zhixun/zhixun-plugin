import {mkdir,readFile,writeFile,realpath,lstat} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createHash,randomBytes} from 'node:crypto'
import {query,verify,fill} from './quarterly.ts'
export const windows=process.platform==='win32'
const title='证券公司人力资源季度报告.docx'
const reference=['f73600f55d309e7a57d4668b7f25a352c816644d17a7d240e2204a861c596eca','932dbf770112afc5f00c91b18366f76fc76bcea1b57b414dc0be29ee1aafe8db']
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
function check(ok,message) {if(!ok)throw Error(message)}
const receipts=new Map()
export async function quarterly(input,home=homedir()){
 const {op,action,id}=input
 const download=action==='download'
 check(op==='quarterly'&&Object.keys(input).length===(download?3:2)&&
   (action==='query'||action==='fill'||action==='template'||download&&typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)),'请求无效。')
 const folder=join(home,'.zhixun','templates','hr-quarterly')
 const output=join(home,'Documents','智询','人力数据报送')
 const read=async (path)=>{
  try{
   const info=await lstat(path)
   check(info.isFile()&&info.size<2*1024*1024&&await realpath(path)===join(await realpath(home),path.slice(home.length+1)),'本机路径无效。')
   return await readFile(path)
  }catch{throw Error('请检查本机季度报告模板和数据文件。')}
 }
 if(download){
   check(typeof id==='string'&&receipts.has(id),'请重新选择生成稿。')
   const bytes=await read(join(output,id,title))
   check(hash(bytes)===receipts.get(id),'文件已修改，请在文档工作台打开最新版本。')
   return {name:title,bytes:bytes.toString('base64')}
 }
 const pages=(prefix)=>Promise.all([1,2,3,4].map(async n=>{
  const png=await read(join(folder,prefix+'-'+n+'.png'))
  check(png.readUInt32BE(0)===0x89504e47,'本机预览图无效。')
  return 'data:image/png;base64,'+png.toString('base64')
 }))
 const [source,sample]=await Promise.all(['source.docx','data.docx'].map(file=>read(join(folder,file))))
 check(hash(source)===reference[0]&&hash(sample)===reference[1],'本机模板或填报数据已变化，请核对版本。')
 const model=await query(source,sample)
 if(action==='template')return {pages:await pages('page'),company:model.rows.get('company'),agency:model.rows.get('agency'),period:model.rows.get('period')}
 const facts=verify(model)
 if(action==='query')return {facts}
 const bytes=await fill(source,model)
 const images=await pages('filled').catch(()=>[])
 const key=randomBytes(16).toString('hex')
 const dest=join(output,key)
 await mkdir(dest,{recursive:true})
 check(await realpath(dest)===join(await realpath(home),dest.slice(home.length+1)),'请检查本机报送目录。')
 const file=join(dest,title)
 await writeFile(file,bytes,{flag:'wx',flush:true})
 const checksum=hash(bytes)
 check(hash(await read(file))===checksum,'保存校验失败，请重新生成。')
 if(receipts.size>=50)receipts.delete(receipts.keys().next().value)
 receipts.set(key,checksum)
 return {id:key,name:title,folder:dest,facts,pages:images}
}
