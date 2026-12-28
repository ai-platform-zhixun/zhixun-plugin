import test from 'node:test'
import assert from 'node:assert/strict'
import { organizationBranches } from '../src/directory-tree.ts'

test('directory preserves paths through sorting, unregistered departments and search', () => {
  const x = {
    path: [], units: [{ label: '机构', count: 18 }, { label: '集团本部', count: 5 }],
    structure: [
      Array.from({length: 18}, (_, index) => ({ label: index ? '部门' + index : null, count: 1, index })),
      [{ label: '部门12', count: 5, index: 0 }],
    ],
  }
  const all = organizationBranches(x, '')
  assert.deepEqual(all.map(b => b.index), [1, 0])
  assert.equal(all[1].departments.length, 17)
  assert.deepEqual(organizationBranches(x, ' 部门12 ').map(b=>[b.index,b.departments[0].index]), [[1,0],[0,12]])
  assert.deepEqual(organizationBranches(x, '不存在'), [])
  const scoped = {...x,path:[0],depts:x.structure[0]}
  assert.deepEqual(organizationBranches(scoped,'部门12').map(b=>b.departments[0].index), [12])
})
