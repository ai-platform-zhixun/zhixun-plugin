// Release machine only. Nothing from the editor, Maven or Vite is needed on the installation machine.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {checkPublication, digest, id} from './office.mjs'

function bundle([comparison,site,host,output,...extra]) {
  if (!output || extra.length) throw Error('用法 node deploy/bundle-windows.mjs <comparison.json> <Web 工程> <运行宿主工程> <输出目录>')
  if (process.platform!=='win32' || process.arch!=='x64') throw Error('请在 Windows x64 制作')
  const {version,artifacts} = JSON.parse(readFileSync(comparison,'utf8'))
  if (!/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(version)) throw Error('版本号无效')
  const web = 'zx-office-'+version+'-web.tgz'
  const engine = 'zx-office-engine-'+version+'-windows-x64.tar.gz'
  const source = dirname(resolve(comparison)), out = resolve(output)
  const archive = join(source,web)
  const name = 'zx-office-'+version+'-web-windows-x64.zip'
  const zip = join(out,name)
  if (existsSync(zip)) throw Error('拒绝覆盖已有发行包 '+zip)
  mkdirSync(out,{recursive:true})
  const tmp = mkdtempSync(join(out,'.office-build-'))
  try {
    const stage = join(tmp,'kit')
    mkdirSync(stage)
    copyFileSync(comparison,join(stage,'comparison.json'))
    copyFileSync(join(source,engine),join(stage,engine))
    if (digest(archive)!==artifacts[web] || digest(join(stage,engine))!==artifacts[engine])
      throw Error('引擎或 Web 归档与构建记录不一致')
    const extract = (path,member) => execFileSync('tar',['-xOf',path,member],{windowsHide:true,maxBuffer:16777216})
    const hash = bytes => createHash('sha256').update(bytes).digest('hex')
    if (hash(extract(join(stage,engine),web))!==artifacts[web]) throw Error('引擎内嵌 Web 包不一致')
    const pub = join(stage,'pub')
    execFileSync(process.execPath,[join(resolve(site),'scripts/publish-office.mjs'),archive,pub],
      {cwd:resolve(site),windowsHide:true,stdio:'inherit'})
    // The comparison digest normalizes the desktop/Web flag. Pin the actual Web bytes here.
    const meta = {format:id,version,archive:digest(archive,'sha512'),engineSha256:artifacts[engine],
      webSha256:artifacts[web],clientSha256:hash(extract(archive,'package/lib/client.js')),
      manifestSha256:digest(join(pub,'manifest.json'))}
    checkPublication(pub,meta)
    writeFileSync(join(stage,'distribution.json'),JSON.stringify(meta,null,2)+'\n')
    for (const file of ['office.mjs','install-web.mjs']) copyFileSync(join(import.meta.dirname,file),join(stage,file))
    copyFileSync(join(resolve(host),'scripts/office-releases.mjs'),join(stage,'office-releases.mjs'))
    writeFileSync(join(stage,'INSTALL.txt'),[
      'ZX Office Web '+version+' | Windows x64 | Node.js 24 x64 | DSH 0.3.0-rc.2',
      'Verify the original ZIP SHA-256 using the trusted release record before running.',
      'From this extracted folder (use a separate private destination outside the site):',
      'node office.mjs install D:\\ZX\\Office',
      'node office.mjs verify D:\\ZX\\Office',
      'Set Java dce.office.releases and Node releases to D:\\ZX\\Office\\releases.json.',
      'Restart the two hosts after adding a version. Activate via the admin page.',
      'Never overwrite a version or remove user data. See the maintenance manual.'
    ].join('\r\n')+'\r\n')
    execFileSync('tar',['-a','-cf',join(tmp,name),'-C',stage,...readdirSync(stage)],{windowsHide:true})
    if (existsSync(zip)) throw Error('目标已存在')
    renameSync(join(tmp,name),zip)
    console.log(digest(zip),zip)
  } finally { rmSync(tmp,{recursive:true,force:true,maxRetries:4}) }
}
try { bundle(process.argv.slice(2)) }
catch (error) { console.error(error.message); process.exitCode=1 }
