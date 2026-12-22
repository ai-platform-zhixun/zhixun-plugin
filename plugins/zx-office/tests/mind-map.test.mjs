import assert from 'node:assert/strict'
import test from 'node:test'
import {checkedTree,layout,printMaps,svgText} from '../src/mind-map.ts'
import {mapFile} from '../src/mind-map-file.ts'

test('preserve full labels, including markup, without active SVG or external references',async()=>{
  const label='项目 <script> & "权限" '+ '实施'.repeat(20)
  const tree=checkedTree({label,children:[{label:'次级'}]})
  const d=layout(tree)
  assert.equal(d.boxes[0].lines.join(''),label)
  const svg=svgText(d)
  assert.ok(!svg.includes('<script>')&&svg.includes('&lt;'))
  const mm=await mapFile({tree,format:'mm'})
  assert.match(mm.bytes.toString(),/&quot;权限&quot;/)
  assert.ok(mm.bytes.toString().includes('<node TEXT="次级">'))
  assert.doesNotMatch(mm.filename,/[<>:"/\\|?*]/)
  await assert.rejects(mapFile({tree,format:'exe'}))
  await assert.rejects(mapFile({tree,format:'png',png:Buffer.from('invalid')}))
})

test('dense maps have bounded pages with complete text and ordered leaves',()=>{
  const tree={label:'计划',children:Array.from({length:119},(_,i)=>({label:'本次项目的目标和验收要求'.repeat(4)+i}))}
  const pages=printMaps(checkedTree(tree),'right')
  assert.ok(pages.length>1)
  const result=[]
  for(const d of pages){
    assert.ok(d.height<=736&&d.width<=556)
    assert.equal(d.boxes[0].label,tree.label)
    for(const b of d.boxes){
      assert.ok(b.x>=0&&b.x+b.w<=d.width&&b.y>=0&&b.y+b.h<=d.height)
      if(b.depth)result.push(b.lines.join(''))
    }
  }
  assert.deepEqual(result,tree.children.map(c=>c.label))
  assert.throws(()=>checkedTree({...tree,children:[...tree.children,{label:'超限'}]}))
})

test('deep branches retain parent context and cannot overflow the paper',()=>{
  const leaves=Array.from({length:35},(_,i)=>({label:'记录'+i}))
  let tree={label:'验收',children:leaves}
  for(let i=0;i<4;i++)tree={label:'阶段'+i,children:[tree]}
  const pages=printMaps(checkedTree(tree),'down')
  const labels=pages.flatMap(d=>d.boxes.filter(b=>b.depth===5).map(b=>b.label))
  assert.deepEqual(labels,leaves.map(l=>l.label))
  for(const d of pages){
    assert.equal(d.boxes[4].label,'验收')
    assert.equal(d.edges.length,d.boxes.length-1)
    assert.ok(d.height<=736)
  }
  assert.throws(()=>checkedTree({label:'超限',children:[tree]}))
})
