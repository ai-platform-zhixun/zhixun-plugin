import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync, existsSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {checkPublication, withRoot, inspectVersion, sealVersion, publishCatalog} from '../deploy/office.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'office install-'))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  return root
}
test('private root excludes other applications and concurrent writers', t => {
  const base = fixture(t)
  writeFileSync(join(base,'employee.txt'),'private')
  assert.throws(() => withRoot(base, true, () => assert.fail()), /非空/)
  const root = join(base,'isolated')
  withRoot(root,true,() => {
    assert.throws(() => withRoot(root,true,() => assert.fail()), /锁/)
  })
  assert.equal(existsSync(join(root,'.install.lock')),false)
  assert.equal(readFileSync(join(base,'employee.txt'),'utf8'),'private')
})
test('the published kernel and client are bound to the exact Office archive', t => {
  const pub = fixture(t)
  mkdirSync(join(pub,'objects'))
  const paths=['/plugins/combo','/plugins/theme.css','/plugins/zx-office/client.js']
  const objects=paths.map(path => {
    const sha256=hash(path)
    writeFileSync(join(pub,'objects',sha256),path)
    return {path,sha256,size:path.length}
  })
  const manifest=JSON.stringify({schemaVersion:'dce.static-probe.v1',kernelVersion:'0.3.0-rc.2',
    plugins:[{name:'zx-office',version:'1.2.3',archive_id:'e'.repeat(128)}],objects})
  writeFileSync(join(pub,'manifest.json'),manifest)
  const meta={version:'1.2.3',archive:'e'.repeat(128),manifestSha256:hash(manifest),clientSha256:hash(paths[2])}
  checkPublication(pub,meta)
  assert.throws(() => checkPublication(pub,{...meta,version:'1.2.4'}),/版本/)
  assert.throws(() => checkPublication(pub,{...meta,clientSha256:hash('other')}),/客户端/)
  writeFileSync(join(pub,'objects',objects[0].sha256),'broken')
  assert.throws(() => checkPublication(pub,meta),/静态资源/)
})
test('receipt catches drift of installed bytes and unexpected files', t => {
  const dir=fixture(t)
  writeFileSync(join(dir,'server.cjs'),'good')
  sealVersion(dir,{version:'1.2.3'})
  assert.equal(inspectVersion(dir).version,'1.2.3')
  writeFileSync(join(dir,'server.cjs'),'wrong')
  assert.throws(() => inspectVersion(dir),/内容/)
  writeFileSync(join(dir,'server.cjs'),'good')
  writeFileSync(join(dir,'extra'),'extra')
  assert.throws(() => inspectVersion(dir),/内容/)
})
test('a failed catalog operation leaves the original untouched and releases the lock', t => {
  const root=fixture(t)
  withRoot(root,true,() => {
    const list=join(root,'releases.json')
    writeFileSync(list,'original')
    assert.throws(() => publishCatalog(root, tmp => {
      writeFileSync(tmp,'partial')
      throw Error('failure')
    }),/failure/)
    assert.equal(readFileSync(list,'utf8'),'original')
    assert.equal(readdirSync(root).filter(s=>s.endsWith('.tmp')).length,0)
  })
})
