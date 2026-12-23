import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const base=fileURLToPath(new URL('../third-party',import.meta.url))
export const sources=JSON.parse(readFileSync(join(base,'sources.json'),'utf8'))
export function verifySources(root=base){
  if(sources.engine!==sources.patches.at(-1)?.sha||sources.patches.length!==5)throw Error('内核来源记录不完整')
  for(const [file,expected] of Object.entries(sources.files)){
    const actual=createHash('sha256').update(readFileSync(join(root,file))).digest('hex')
    if(actual!==expected)throw Error('第三方构建输入校验失败 '+file)
  }
}
