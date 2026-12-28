import test from 'node:test'
import assert from 'node:assert/strict'
import { organizationBranches } from '../src/directory-tree.ts'
import { unitPlan } from '../src/reading-examples.ts'
import { totals } from '../src/personnel-rollup.ts'

const units=Object.entries(totals.units).map(([label,v])=>({label,count:v.staff}))
const structure=units.map(({label})=>label==='集团本部'?[{label:'信息科技二部',count:52,index:7}]:[])
const data={count:1532,path:[],tags:[],units,structure}

test('both pickers keep department identifiers when searching or sorting group first',()=>{
  const all=organizationBranches(data,'')
  assert.equal(all[0].label,'集团本部')
  assert.equal(all.length,7)
  assert.equal(all.reduce((n,row)=>n+row.count,0),1532)
  const [unit]=organizationBranches(data,'科技二部')
  assert.equal(unit.index,units.findIndex(u=>u.label==='集团本部'))
  assert.equal(unit.departments[0].index,7)
  assert.deepEqual(organizationBranches(data,'空集合'),[])
  assert.deepEqual(organizationBranches({...data,units:[]},''),[])
})

test('the selected profile still owns acceptance and headcount evidence',()=>{
  const rows=units.map(u=>unitPlan(u.label))
  assert.equal(rows.reduce((n,row)=>n+row.done,0),36)
  assert.equal(rows.reduce((n,row)=>n+row.total,0),48)
  assert.equal(rows.reduce((n,row)=>n+row.staff,0),1532)
  assert.deepEqual(totals.roster.values.slice(-2),[1529,1532])
  assert.deepEqual(totals.group.slice(-2).map(v=>v.rate),[116.1,118.5])
})
