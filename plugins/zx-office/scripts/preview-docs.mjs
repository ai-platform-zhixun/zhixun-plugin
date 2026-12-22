// A loaded tab keeps its old chunks. Only switch the page after the new
// content-addressed assets have been written to the desktop preview.
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
export async function refreshPage(runtime, app, buildPage) {
  assert.ok(app === 'docs' || app === 'sheets')
  const label = app === 'docs' ? 'word' : 'excel'
  const plugin = resolve(import.meta.dirname, '..')
  const base = join(plugin,'runtime')
  assert.equal(dirname(runtime),base)
  assert.match(basename(runtime),/^native-brand-\d+\.\d+\.\d+$/)
  const live = join(runtime,app,'out/renderer')
  const entry = join(live,'index.html')
  for (const path of [entry,join(live,'assets')]) assert.equal(await realpath(path),path)
  const original = await readFile(entry)
  const stage = await mkdtemp(join(base,'zx-'+app+'-'))
  const previous = process.cwd()
  try {
    await buildPage(stage)
    const page = join(stage,'out/renderer')
    const html = await readFile(join(page,'index.html'))
    assert.match(html.toString(), /src="\.\/assets\/index-[\w-]+\.js"/)
    const fresh = []
    for (const file of await readdir(join(page,'assets'),{withFileTypes:true})) {
      assert.ok(file.isFile())
      const source = join(page,'assets',file.name)
      const dest = join(live,'assets',file.name)
      try {
        assert.equal(await realpath(dest),dest)
        assert.equal(digest(await readFile(source)),digest(await readFile(dest)),file.name)
      } catch (err) {
        if (err.code !== 'ENOENT') throw err
        fresh.push({source,dest})
      }
    }
    const evidence = join(plugin,'.evidence')
    await mkdir(evidence,{recursive:true})
    assert.equal(await realpath(evidence),evidence)
    await writeFile(join(evidence,label+'-preview-'+digest(original)+'.html'),original)
    for (const {source,dest} of fresh) await copyFile(source,dest,constants.COPYFILE_EXCL)
    assert.equal(digest(await readFile(entry)),digest(original),'Preview changed while building')
    if (!html.equals(original)) await rename(join(page,'index.html'),entry)
    assert.equal(digest(await readFile(entry)),digest(html))
    console.log(label+' preview',digest(original),'->',digest(html),fresh.length,'new assets')
  } finally {
    process.chdir(previous)
    assert.equal(await realpath(stage),stage)
    assert.equal(dirname(stage),base)
    await rm(stage,{recursive:true,force:true,maxRetries:5,retryDelay:200})
  }
}
