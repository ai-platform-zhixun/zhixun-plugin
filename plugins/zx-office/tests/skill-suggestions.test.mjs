import assert from 'node:assert/strict'
import test from 'node:test'
import {guides,recommend} from '../src/skill-suggestions.ts'
const catalog={entries:guides.map(g=>({name:g.name,description:'内置 · '+g.reason})),hidden:[],unavailable:false}
test('recommend by editor and intent and never override disabled skills',()=>{
  for(const g of guides){
    assert.equal(recommend(g.editor,g.example,catalog)?.name,g.name)
    assert.equal(recommend(g.editor,'不用'+g.example,catalog),undefined)
    assert.equal(recommend(g.editor,g.example,{...catalog,hidden:[g.name]}),undefined)
  }
  assert.equal(recommend('docs','查找公式错误',catalog),undefined)
  assert.equal(recommend('sheets','检查空值和公式',catalog),undefined)
  assert.equal(recommend('slides','经营复盘是什么',catalog),undefined)
})
test('shared rule requires an explicit name, not a match buried in its description',()=>{
  const c={...catalog,entries:[{name:'年报核对',description:'技能库 · 可用于公文校核'}]}
  assert.equal(recommend('docs','公文校核',c),undefined)
  assert.equal(recommend('docs','使用年报核对',c)?.name,'年报核对')
})
