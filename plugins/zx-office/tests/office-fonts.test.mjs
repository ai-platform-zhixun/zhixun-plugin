import test from 'node:test'
import assert from 'node:assert/strict'
import {editorFonts,fontAsset,fontStyle,isOfficeCjkFont,officeFallback} from '../src/office-fonts.ts'

const fonts=['HarmonyOS Sans SC','思源宋体','霞鹜文楷 GB','不寐仿宋 Book']
const all=fontStyle(()=>true).match(/data-faces="([^"]+)"/)?.[1]??''

test('menus reflect only available files, respect installed aliases and support a Harmony-only host',()=>{
  const system=['SimSun','Noto Sans CJK SC']
  assert.equal(editorFonts(system,''),system)
  assert.equal(fontStyle(()=>false),'')
  const old=fontStyle(name=>name==='LICENSE.txt'||name.startsWith('HarmonyOS'))
  assert.deepEqual(editorFonts(null,old.match(/data-faces="([^"]+)"/)?.[1]??''),fonts.slice(0,1))
  assert.deepEqual(editorFonts(system,all),[...fonts,...system])
  assert.deepEqual(editorFonts(['Source Han Serif SC','harmonyos sans sc'],all),[...fonts.slice(2),'Source Han Serif SC','harmonyos sans sc'])
})

test('only fixed, licensed font files get a local URL',()=>{
  const style=fontStyle(()=>true)
  for(const face of ['HarmonyOS_Sans_SC_Regular.ttf','HarmonyOS_Sans_SC_Bold.ttf','SourceHanSerifSC-Regular.otf',
    'LXGWWenKaiGB-Regular.ttf','ZXDocumentFangSong-Web.woff']){
    const url='/__office-fonts/'+face
    assert.ok(style.includes(url))
    assert.equal(fontAsset(url),face)
  }
  for(const path of ['/__office-fonts/../foo','/__office-fonts/LICENSE.txt','/__office-fonts/SourceHanSerifSC-Regular.otf/other']){
    assert.equal(fontAsset(path),undefined)
  }
  assert.match(style,/font-weight:700/)
  assert.equal(fontStyle(name=>!name.endsWith('LICENSE.txt')).includes('SourceHanSerifSC'),false)
})

test('Word distinguishes FangSong before Song and retains system alternatives ahead of open substitutes',()=>{
  assert.deepEqual(officeFallback('仿宋体_GB2312',all),['FangSong','STFangsong','不寐仿宋 Book'])
  assert.deepEqual(officeFallback('楷体_GB2312',all),['KaiTi','STKaiti','Kaiti SC','霞鹜文楷 GB'])
  assert.deepEqual(officeFallback('方正小标宋简体',all),['SimSun','STSong','Songti SC','思源宋体'])
  for(const name of ['Arial','Times New Roman','宋体-繁','MS Mincho'])assert.equal(officeFallback(name,all),undefined)
  assert.equal(officeFallback('仿宋',''),undefined)
})

test('Word recognizes bundled Chinese families in both layout and the DOCX East Asian slot',()=>{
  for(const name of [...fonts,'Source Han Serif SC','LXGW WenKai GB','Insomnia FangSong Book','harmonyos sans sc','HarmonyOS Sans SC Bold']){
    assert.ok(isOfficeCjkFont(name))
  }
  for(const name of ['HarmonyOS Sans','Arial','HarmonyOS Sans SC Latin'])assert.equal(isOfficeCjkFont(name),false)
})
