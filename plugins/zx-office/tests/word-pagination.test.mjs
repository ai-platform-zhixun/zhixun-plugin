import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { withWordPagination } from '../scripts/word-pagination.mjs'

const file = name => new URL('../engine/apps/docs/src/renderer/' + name, import.meta.url)
const read = name => readFileSync(file(name), 'utf8').replaceAll('\r\n','\n')
const patch = (name, input = read(name)) => withWordPagination(file(name).pathname, input, (text, from, to) => {
  assert.equal(text.split(from).length, 2, 'GenOffice hook changed: ' + from)
  return text.replace(from, () => to)
})

test('Word lead margins retain print and preview scope without invalidating every descendant', () => {
  const css = read('styles.css')
  const out = patch('styles.css')
  for (const cls of ['.page-break-lead', '.page-break-lead-trim']) {
    assert.ok(out.includes(cls + ':not(.measuring-natural :where(' + cls + ')) {'))
    assert.throws(() => patch('styles.css', css.replace(cls + ':not(', '.moved:not(')), /hook changed/)
  }
  assert.equal(out.replace(/:where\(\.page-break-lead(?:-trim)?\)/g, '*'), css)
  assert.equal(withWordPagination('/apps/sheets/src/renderer/styles.css', css), css)
})

test('skip a settled font notification only when the initial layout already has current metrics', () => {
  const app = patch('App.tsx')
  const from = app.indexOf('const onFontsChanged =')
  const to = app.indexOf('document.fonts.addEventListener', from)
  assert.ok(from > 0 && to > from)
  const code = stripTypeScriptTypes(app.slice(from, to))
  function check({loading=false, settled=false, disposed=false, changed=false}={}) {
    const calls=[]
    let ready
    const event=runInNewContext(code + '\nonLoadingDone', {
      disposed, document:{fonts:{status:loading?'loading':'loaded', ready:{then(fn){ready=fn;return this},catch(){}}}},
      takeSettledMetricFaces(){calls.push('check');return settled},
      fileCtxRef:{current:{doc:{parsed:{}}}}, liveStylesRef:{current:null},
      docStyleCss(){return 'metrics'}, setDocCss(value){calls.push(value)},
      bumpLineSampleFontEpoch(){calls.push('epoch')},
      bumpHfProbeFontEpoch(){calls.push('header')}, hfTimer:undefined,
      window:{setTimeout(){calls.push('timer')}}, onUpdate(){calls.push('layout')}
    })
    if(changed)event()
    else ready()
    return calls
  }
  assert.deepEqual(check(), ['check'])
  assert.deepEqual(check({disposed:true,settled:true}), [])
  assert.deepEqual(check({settled:true}), ['check','epoch','metrics','layout'])
  for(const flags of [{loading:true},{changed:true}])assert.deepEqual(check(flags), ['check','epoch','header','timer','layout'])
  assert.throws(() => patch('App.tsx', read('App.tsx').replace('if (takeSettledMetricFaces())','if (true)')),/hook changed/)
})
