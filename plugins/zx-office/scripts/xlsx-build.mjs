import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,lstatSync,readFileSync,readdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {delimiter,join} from 'node:path'
import {kwSource} from './dev-paths.mjs'

export const xlsxCrate=kwSource('apps/sheets/native/xlsx-engine')
export const xlsxBinary='sheets/native/xlsx-engine/target/release/xlsx-sidecar'
export const fileHash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')

// The Rust input lives outside the plugin. Use the same relative names on
// Windows and WSL and ignore only Cargo's generated output.
export function sourceHash(root,expected){
  const hash=createHash('sha256')
  function add(rel){
    const path=join(root,rel)
    const stat=lstatSync(path)
    if(stat.isSymbolicLink())throw Error('原生表格源码不允许链接')
    if(stat.isDirectory()){
      for(const name of readdirSync(path).sort()){
        if(!rel&&name==='target')continue
        add(rel?rel+'/'+name:name)
      }
    }else if(stat.isFile())hash.update(rel).update('\0').update(fileHash(path))
    else throw Error('原生表格源码包含异常文件')
  }
  add('')
  const value=hash.digest('hex')
  if(expected!==undefined&&expected!==value)throw Error('原生表格源码已变化，请重新运行 pack:all')
  return value
}

export function linuxCargo(crate,plugin,home){
  const tool=join(home,'.local','zhixun-rust')
  const bin=join(tool,'rustup','toolchains','stable-x86_64-unknown-linux-gnu','bin')
  const env={...process.env,CARGO_NET_OFFLINE:'true',
    CARGO_TARGET_DIR:join(home,'.local','zhixun-build','xlsx-target')}
  if(existsSync(join(bin,'cargo'))){
    env.PATH=bin+delimiter+env.PATH
    env.CARGO_HOME=join(tool,'cargo')
    env.RUSTUP_HOME=join(tool,'rustup')
  }
  const args=['build','--release','--locked','--offline','--manifest-path',join(crate,'Cargo.toml'),'--bin','xlsx-sidecar']
  const vendor=join(plugin,'runtime','sheets-vendor')
  if(existsSync(vendor))args.push('--config','source.crates-io.replace-with="pinned"','--config','source.pinned.directory='+JSON.stringify(vendor))
  if(existsSync(join(crate,'.cargo','config.toml')))args.push('--config',join(crate,'.cargo','config.toml'))
  return {env,args}
}

export function buildLinuxSheets(root,expected){
  assert.match(expected,/^[a-f0-9]{64}$/)
  sourceHash(xlsxCrate,expected)
  const {args,env}=linuxCargo(xlsxCrate,root,homedir())
  // Use the executable reported by this exact Cargo invocation. No fallback
  // to an existing file when the build fails or does not produce the binary.
  const lines=execFileSync('cargo',[...args,'--message-format=json-render-diagnostics'],{
    env,cwd:root,stdio:['ignore','pipe','inherit'],encoding:'utf8',maxBuffer:16*1024*1024
  }).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))
  const binaries=lines.filter(item=>item.reason==='compiler-artifact'&&item.target.name==='xlsx-sidecar'&&item.executable)
  assert.equal(binaries.length,1,'没有唯一的 Linux 表格程序')
  sourceHash(xlsxCrate,expected)
  return binaries[0].executable
}

export function verifyPair(pair,windows,linux,source){
  for(const value of [windows,linux,source])assert.match(value,/^[a-f0-9]{64}$/)
  assert.deepEqual(pair,{source,windows,linux},'原生表格构建来源或程序不匹配')
  return pair
}
