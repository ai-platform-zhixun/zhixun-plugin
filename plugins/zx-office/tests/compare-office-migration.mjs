// Run after verify-packages.mjs. The baseline is the retained pre-migration candidate.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {version} from '../scripts/version.mjs'
import {fileHash} from '../scripts/xlsx-build.mjs'

const dir=resolve(import.meta.dirname,'../release')
function candidate(v){
  const report=JSON.parse(readFileSync(join(dir,'zx-office-'+v+'-comparison.json'),'utf8'))
  assert.equal(report.version,v)
  const names=['zx-office-'+v+'.tgz','zx-office-'+v+'-web.tgz','zx-office-engine-'+v+'-linux-x64.tar.gz']
  for(const name of names)assert.equal(fileHash(join(dir,name)),report.artifacts[name],name)
  return report
}
const baseline=candidate('0.30.16')
const current=candidate(version)
assert.notEqual(current.version,baseline.version)
assert.equal(current.clientSha256,baseline.clientSha256,'Shared panel changed')
assert.equal(current.xlsxPair.source,baseline.xlsxPair.source,'XLSX sources changed')
assert.deepEqual(current.renderers,baseline.renderers,'Editor resources changed')
console.log('PASS',version,'against',baseline.version,'shared panel, XLSX source and',
  Object.values(current.renderers).reduce((sum,item)=>sum+item.count,0),'editor and Web preload resources')
