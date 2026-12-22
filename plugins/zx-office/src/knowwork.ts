import {execFile} from 'node:child_process'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'

const run=promisify(execFile)

// Only the pinned script sees the document. Never accept a path or a command from the model.
export async function validateSlidePackage(bytes:Uint8Array,scripts:readonly [string,string,string]){
  const {ZX_OFFICE_PYTHON:python}=process.env
  if(!python)throw Error('未配置 KnowWork 文稿检查工具')
  const dir=await mkdtemp(join(tmpdir(),'zx-pptx-'))
  try{
    const validator=join(dir,'validate.py')
    for(const [i,name] of ['validate.py','ooxml.py','soffice.py'].entries()){
      await writeFile(join(dir,name),scripts[i],{flag:'wx'})
    }
    const file=join(dir,'document.pptx')
    await writeFile(file,bytes,{flag:'wx'})
    try{
      await run(python,['-I','-B','-X','utf8',validator,file],{windowsHide:true,timeout:30000,maxBuffer:128*1024})
    }catch(error){
      const invalid=error instanceof Error && 'code' in error && error.code===1
      throw Error(invalid?'KnowWork 文稿结构检查未通过，请检查文件。':'不能运行 KnowWork 文稿检查，请检查本地 Python 运行环境。',{cause:error})
    }
  }finally{
    await rm(dir,{recursive:true,force:true})
  }
}
