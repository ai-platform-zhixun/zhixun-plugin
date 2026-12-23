import {createHash} from 'node:crypto'
import {lstatSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'

// Include local template bytes and new files even when Git ignores them.
// Only the aggregate digest leaves the builder.
export function packInputs(root,expected){
  const digest=createHash('sha256')
  function add(relative){
    // npm workspace links and these regenerated outputs are never source inputs.
    if(/^engine\/(?:node_modules|(?:apps|packages)\/[^/]+\/node_modules|apps\/shell\/(?:web-preloads|build))$/.test(relative))return
    const path=join(root,relative)
    const stat=lstatSync(path)
    if(stat.isSymbolicLink())throw Error('构建输入不允许包含链接 '+relative)
    if(stat.isDirectory()){
      for(const name of readdirSync(path).sort())add(relative+'/'+name)
    }else if(stat.isFile()){
      const content=createHash('sha256').update(readFileSync(path)).digest()
      digest.update(relative).update('\0').update(content)
    }else throw Error('无效构建输入 '+relative)
  }
  for(const path of ['package.json','cordis.patch.yml','README.md','src','scripts','engine','third-party'])add(path)
  const actual=digest.digest('hex')
  if(expected!==undefined&&actual!==expected)throw Error('构建输入已变化，停止使用本轮产物。请在编辑完成后重新运行 npm.cmd run pack:all。')
  return actual
}
