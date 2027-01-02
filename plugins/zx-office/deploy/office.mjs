// Offline, trusted distribution only. Verify the ZIP against a separate release digest first.
import {execFileSync} from 'node:child_process'
import {createHash, randomUUID} from 'node:crypto'
import {
  closeSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync
} from 'node:fs'
import {join, resolve, parse} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

const here = import.meta.dirname
export const id = 'zx-office.windows.v1'
const versionPattern = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/
const receipt = 'installed.json'
const json = file => JSON.parse(readFileSync(file,'utf8'))
const save = (file,value) => writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx',flush:true})
const run = (program,args) => execFileSync(program,args,{windowsHide:true,stdio:'pipe'})
const buffer = Buffer.alloc(1024*1024)
export function digest(file,algorithm='sha256') {
  const hash = createHash(algorithm)
  const fd = openSync(file,'r')
  try {
    for (let length; (length=readSync(fd,buffer))>0;) hash.update(buffer.subarray(0,length))
    return hash.digest('hex')
  } finally { closeSync(fd) }
}

export function checkPublication(pub,meta) {
  const file = join(pub,'manifest.json')
  if (digest(file)!==meta.manifestSha256) throw Error('静态清单摘要错误')
  const manifest = json(file)
  const plugin = manifest.plugins?.[0]
  if (manifest.schemaVersion!=='dce.static-probe.v1' || manifest.kernelVersion!=='0.3.0-rc.2' ||
      manifest.plugins?.length!==1 || plugin?.name!=='zx-office' ||
      plugin.version!==meta.version || plugin.archive_id!==meta.archive) throw Error('静态发布物版本或归档不符')
  const required = new Set(['/plugins/combo','/plugins/theme.css','/plugins/zx-office/client.js'])
  for (const item of manifest.objects) {
    if (!required.delete(item.path) || !/^[a-f0-9]{64}$/.test(item.sha256)) throw Error('静态资源清单无效')
    const asset = join(pub,'objects',item.sha256)
    if (lstatSync(asset).size!==item.size || digest(asset)!==item.sha256) throw Error('静态资源损坏 '+item.path)
    if (item.path==='/plugins/zx-office/client.js' && item.sha256!==meta.clientSha256)
      throw Error('客户端与构建记录不一致')
  }
  if (required.size) throw Error('静态资源不完整')
}

function inventory(dir) {
  const hash = createHash('sha256')
  function visit(relative) {
    for (const part of readdirSync(join(dir,relative)).sort()) {
      if (!relative && part===receipt) continue
      const name = join(relative,part), file = join(dir,name), stat = lstatSync(file)
      if (stat.isDirectory()) visit(name)
      else if (stat.isFile()) hash.update(name).update('\0').update(digest(file))
      else throw Error('安装目录含链接或特殊文件 '+name)
    }
  }
  visit('')
  return hash.digest('hex')
}
export function sealVersion(dir,meta) {
  save(join(dir,receipt),{meta,sha256:inventory(dir)})
}
export function inspectVersion(dir) {
  if (!lstatSync(dir).isDirectory() || !lstatSync(join(dir,receipt)).isFile()) throw Error('无效的版本目录')
  const saved = json(join(dir,receipt))
  if (saved.sha256!==inventory(dir)) throw Error('安装内容已变化，请保留现场并使用可信离线包重新部署到新目录 '+dir)
  return saved.meta
}

export function withRoot(input,create,action) {
  const path = resolve(input)
  if (path===parse(path).root || path.startsWith('\\\\')) throw Error('需要本机专用子目录')
  if (create) mkdirSync(path,{recursive:true})
  if (!lstatSync(path).isDirectory()) throw Error('安装目录不能是链接')
  const root = realpathSync(path)
  const marker = join(root,'.zx-office')
  const lock = join(root,'.install.lock')
  try { writeFileSync(lock,String(process.pid),{flag:'wx'}) }
  catch (error) {
    if (error.code==='EEXIST') throw Error('安装锁已存在，请核对维护进程 '+lock)
    throw error
  }
  try {
    if (!existsSync(marker)) {
      if (!create || readdirSync(root).length!==1) throw Error('非空或未经本工具管理的目录')
      writeFileSync(marker,id,{flag:'wx'})
    }
    if (!lstatSync(marker).isFile() || readFileSync(marker,'utf8')!==id) throw Error('安装目录标记无效')
    return action(root)
  } finally { rmSync(lock,{force:true}) }
}

export function publishCatalog(root,generate) {
  const tmp = join(root,'.catalog-'+randomUUID()+'.tmp')
  try {
    generate(tmp)
    renameSync(tmp,join(root,'releases.json'))
  } finally { rmSync(tmp,{force:true}) }
}

function entry(root,meta) {
  const base = join(root,meta.version)
  return {version:meta.version,archive:meta.archive,bundle:join(base,'runtime'),
    publication:join(base,'pub'),manifestSha256:meta.manifestSha256}
}

function checkCatalog(root) {
  const file = join(root,'releases.json')
  const installed = readdirSync(root).filter(name=>versionPattern.test(name))
  if (!existsSync(file)) {
    if (installed.length) throw Error('已有版本但清单缺失，请先恢复原清单')
    return []
  }
  if (!lstatSync(file).isFile()) throw Error('清单必须是普通文件')
  const rows = json(file)
  if (!Array.isArray(rows) || !rows.length || rows.length>16 ||
      installed.length!==rows.length || new Set(rows.map(r=>r.version)).size!==rows.length) throw Error('版本清单异常')
  for (const row of rows) {
    if (!versionPattern.test(row.version)) throw Error('版本号无效')
    const meta = inspectVersion(join(root,row.version))
    if (meta.version!==row.version || !isDeepStrictEqual(row,entry(root,meta))) throw Error('版本清单与安装记录不符')
    checkPublication(row.publication,meta)
  }
  return rows
}

function install(root,rows) {
  const meta = json(join(here,'distribution.json'))
  const version = meta.version
  if (meta.format!==id || !versionPattern.test(version)) throw Error('不是 Windows x64 文档工作台发行包')
  const engine = 'zx-office-engine-'+version+'-windows-x64.tar.gz'
  const web = 'zx-office-'+version+'-web.tgz'
  const report = json(join(here,'comparison.json'))
  if (report.version!==version || report.artifacts[engine]!==meta.engineSha256 ||
      report.artifacts[web]!==meta.webSha256 || digest(join(here,engine))!==meta.engineSha256)
    throw Error('引擎损坏或构建记录不匹配')
  checkPublication(join(here,'pub'),meta)
  const destination = join(root,version)
  if (rows.some(r=>r.version===version)) {
    if (!isDeepStrictEqual(json(join(destination,receipt)).meta,meta)) throw Error('拒绝覆盖同版本不同内容')
    console.log('已安装且内容一致，无需变更',version)
    return rows
  }
  if (rows.length>=16 || rows.some(r=>r.archive===meta.archive)) throw Error('版本目录已满或归档重复')
  if (existsSync(destination)) throw Error('已有未登记的版本目录，请核查后再试 '+destination)
  const stage = mkdtempSync(join(root,'.stage-'))
  let moved = false
  try {
    run(process.execPath,[join(here,'install-web.mjs'),join(here,'comparison.json'),stage])
    const runtime = join(stage,'runtime')
    renameSync(join(stage,version+'-windows-x64'),runtime)
    const tgz = join(runtime,web)
    if (digest(tgz,'sha512')!==meta.archive || digest(tgz)!==meta.webSha256) throw Error('内嵌 Web 归档不匹配')
    run('tar',['-xzf',tgz,'-C',runtime])
    const pkg = json(join(runtime,'package/package.json'))
    if (pkg.name!=='zx-office' || pkg.zhixunHost!=='web' || pkg.version!==version ||
        pkg.engines?.dsh!=='0.3.0-rc.2' || pkg.exports?.['.']!=='./lib/index.js' ||
        !lstatSync(join(runtime,'package/lib/index.js')).isFile() ||
        digest(join(runtime,'package/lib/client.js'))!==meta.clientSha256) throw Error('Web 入口或版本不匹配')
    cpSync(join(here,'pub'),join(stage,'pub'),{recursive:true})
    checkPublication(join(stage,'pub'),meta)
    sealVersion(stage,meta)
    renameSync(stage,destination)
    moved = true
    const next = [...rows,entry(root,meta)]
    publishCatalog(root,tmp=>{
      run(process.execPath,[join(here,'office-releases.mjs'),tmp,...next.flatMap(r=>[r.bundle,r.publication])])
      if (!isDeepStrictEqual(json(tmp),next)) throw Error('新清单复核失败')
    })
    return next
  } catch (error) {
    // Only the directory created by this operation is disposable before the catalog commit.
    if (moved) rmSync(destination,{recursive:true,maxRetries:4})
    throw error
  } finally { if (!moved) rmSync(stage,{recursive:true,force:true,maxRetries:4}) }
}

function main([cmd,input,...extra]) {
  if (process.platform!=='win32' || process.arch!=='x64' || Number(process.versions.node.split('.')[0])<24)
    throw Error('需要 Windows x64 和 Node.js 24 x64')
  if (!['install','verify'].includes(cmd) || !input || extra.length)
    throw Error('用法 node office.mjs install|verify <本机专用安装目录>')
  withRoot(input,cmd==='install',root=>{
    const before = checkCatalog(root)
    const rows = cmd==='install' ? install(root,before) : before
    if (!rows.length) throw Error('尚未登记版本')
    console.log('可用版本',rows.map(r=>r.version).join(', '),'\n共享清单',join(root,'releases.json'))
    if (rows!==before) console.log('请让 Java 与 Node 同步加载清单后，在管理文档工作台中选择版本。')
  })
}
if (process.argv[1] && resolve(process.argv[1])===import.meta.filename) {
  try { main(process.argv.slice(2)) }
  catch (error) { console.error(error.stderr?.toString().trim() || error.message); process.exitCode=1 }
}
