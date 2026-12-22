import test from 'node:test'
import assert from 'node:assert/strict'
import {officeSkills} from '../src/office-skills.ts'
test('private skills remain scoped and only currently user-invocable shared skills can be read',async()=>{
  const enabled={name:'demo',description:'demo',content:'demo body',invocation:{userInvocable:true}}
  const hidden={...enabled,name:'hidden',invocation:{userInvocable:false}}
  const registry={list:async()=>[enabled,hidden],get:async()=>enabled}
  const config={skills:{sheets:{shared:[]},docs:{bundled:[]}}}
  assert.deepEqual((await officeSkills(config,registry,'docs')).entries.map(s=>s.name),['demo'])
  assert.equal(await officeSkills(config,registry,'slides','demo'),'demo body')
  await assert.rejects(officeSkills(config,registry,'slides','hidden'))
  await assert.rejects(officeSkills(config,registry,'sheets','demo'))
  await assert.rejects(officeSkills(config,registry,'docs','经营复盘'))
  enabled.invocation.userInvocable=false
  await assert.rejects(officeSkills(config,registry,'slides','demo'))
  assert.match(await officeSkills(config,undefined,'slides','经营复盘'),/区分存量和流量、人数和次数。未经核验的原因不得写成事实/)
})
