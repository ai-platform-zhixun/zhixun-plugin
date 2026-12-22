import test from 'node:test'
import assert from 'node:assert/strict'
import {createsReport,reportMode} from '../src/report-style.ts'
import {OfficeSkillAccess} from '../src/skill-access.ts'
import {discoverOffice} from '../src/office-route.ts'
test('automatic design respects custom visuals, group intent and manual override',()=>{
  for(const [query,expected] of [['生成10页PPT','standard'],['做一份集团风格PPT，自由排版','brand'],
    ['生成PPT，不用模板','free'],['生成PPT，不基于模板','free'],['生成一份PPT，暗色','free'],['生成集团标准模板PPT','standard']]){
    assert.ok(createsReport(query))
    assert.equal(reportMode(query,'auto'),expected)
    assert.equal(reportMode(query,'brand'),'brand')
  }
  assert.ok(!createsReport('修改现有PPT，改为自由设计'))
})
test('the bundled visual skill has its own permissions and free mode excludes group skills',async()=>{
  const query='制作集团经营复盘PPT，沿用集团视觉规范'
  const request=(query,select)=>discoverOffice({},undefined,{query,select,kind:'slides',hidden:[]},new AbortController().signal)
  const skills=new OfficeSkillAccess(request)
  await skills.reset(query,[])
  const [id]=skills.catalog.find(([,name])=>name==='集团视觉规范')
  assert.equal(skills.rules,'')
  await skills.load([id])
  assert.match(skills.rules,/母版/)
  assert.doesNotMatch(skills.rules,/base64|image\/|\.potx|\.pptx/)
  await skills.reset(query,[])
  skills.exclude(['集团视觉规范','集团汇报选版'])
  assert.doesNotMatch(skills.systemPrompt,/集团视觉规范|集团汇报选版/)
  assert.match(skills.systemPrompt,/经营复盘/)
  assert.equal(skills.rules,'')
})
