import test from 'node:test'
import assert from 'node:assert/strict'
import {readZoom,rememberZoom,stepZoom,scrollPixels,zoomSteps} from '../src/workbench-zoom.ts'

test('人力缩放只保存有效百分比，默认 100%，首尾不越界',()=>{
 const values=new Map()
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
 assert.equal(readZoom(storage),100)
 for(const n of zoomSteps){
   rememberZoom(n,storage)
   assert.equal(readZoom(storage),n)
 }
 assert.equal(values.size,1)
 assert.deepEqual([...values.values()],['125'])
 for(const s of ['','0','90%','90.1','99','900','NaN','null','75px'])assert.equal(readZoom({getItem:()=>s}),100)
 assert.equal(stepZoom(75,-1),75)
 assert.equal(stepZoom(125,1),125)
 assert.equal(stepZoom(100,-1),95)
 assert.equal(stepZoom(95,1),100)
})
test('禁用本地存储时，视图仍可用',()=>{
 const deny=()=>{throw Error('denied')}
 assert.equal(readZoom({getItem:deny}),100)
 assert.doesNotThrow(()=>rememberZoom(90,{setItem:deny}))
})
test('按实际页面比例将视口像素换成滚动距离，支持小于和大于原始比例',()=>{
 assert.equal(scrollPixels({currentCSSZoom:0.75},300),400)
 assert.equal(scrollPixels({currentCSSZoom:1.25},-500),-400)
 assert.equal(scrollPixels({closest:()=>({style:{getPropertyValue:()=>'.9'}})},90),100)
 assert.equal(scrollPixels({},135),135)
})
