import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {sourceHash,verifyPair,linuxCargo} from '../scripts/xlsx-build.mjs'

test('both platforms read source and locked dependency bytes, not previous products',t=>{
  const root=mkdtempSync(join(tmpdir(),'office-crate-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  for(const dir of ['src','target','.cargo'])mkdirSync(join(root,dir))
  for(const name of ['Cargo.toml','Cargo.lock','src/main.rs','.cargo/config.toml'])writeFileSync(join(root,name),'original')
  let hash=sourceHash(root)
  writeFileSync(join(root,'target','old'),'irrelevant')
  assert.equal(sourceHash(root),hash)
  for(const name of ['Cargo.toml','Cargo.lock','src/main.rs','.cargo/config.toml','build.rs']){
    writeFileSync(join(root,name),'changed')
    assert.throws(()=>sourceHash(root,hash),/源码/)
    hash=sourceHash(root)
  }
})

test('the staged binaries must match the locked pair, rejecting substituted or unrelated sidecars',()=>{
  const hash='a'.repeat(64),windows='b'.repeat(64),linux='c'.repeat(64)
  const pair={source:hash,windows,linux}
  assert.deepEqual(verifyPair(pair,windows,linux,hash),pair)
  for(const item of [null,{...pair,source:''},{...pair,windows:linux},{...pair,linux:windows},{...pair,source:linux}])
    assert.throws(()=>verifyPair(item,windows,linux,hash))
})

test('Linux build always runs locked and offline against the repository crate',()=>{
  const {args,env}=linuxCargo('/source/xlsx','/repo','/user')
  for(const flag of ['--offline','--locked','--release'])assert.ok(args.includes(flag))
  assert.equal(env.CARGO_NET_OFFLINE,'true')
  assert.equal(args[args.indexOf('--manifest-path')+1],join('/source/xlsx','Cargo.toml'))
})
