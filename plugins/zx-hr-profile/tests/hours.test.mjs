import test from 'node:test'
import assert from 'node:assert/strict'
import {
  report,
  compareDay,
  heatRows,
  intent,
  change,
  initial,
  readTopics,
  storeTopic,
  suggestions,
  topicsKey,
} from '../src/hours.ts'

test('complete week, peak and matched weekday retain their own denominators', () => {
  assert.equal(report.mean.n, 235)
  assert.equal(report.mean.hours, '8.12')
  assert.equal(report.peak.date, '12/15')
  assert.equal(report.peakMinutes, 28)
  assert.equal(report.endSpan, 33)
  assert.equal(compareDay(2).minutes, 26)
  assert.equal(compareDay(2).endDelta, 21)
  assert.equal(compareDay(3).minutes, -7)
  assert.equal(heatRows[0][5], null)
  assert.equal(heatRows[1][5].date, '12/19')
  assert.equal(
    report.groups.reduce((total, g) => total + g.staff, 0),
    24,
  )
  assert.equal(
    report.groups.reduce((total, g) => total + g.valid, 0),
    20,
  )
  assert.equal(report.gap, '1.2')
})
test('ribbon and follow-up intents keep heatmap when adding, restoring and saving', () => {
  let view = initial
  for (const [prompt, action] of [
    ['哪一天工时最长', 'peak'],
    ['把每日人均工时换成热力图，按星期排列。', 'heat'],
    ['保留热力图，再加一张每天的平均下班时间趋势图。', 'end'],
    ['再加下班趋势', 'end'],
    ['结合人员配置，比较交付组和运行组的人数与工时', 'cross'],
  ]) {
    assert.equal(intent(prompt), action)
    view = change(view, action)
  }
  assert.equal(view.chart, 'heat')
  assert.equal(view.end, true)
  assert.equal(view.cross, true)
  assert.equal(intent('把两组对比存为专题，然后恢复默认画像。'), 'saveReset')
  assert.deepEqual(change(view, 'reset'), initial)
  assert.equal(intent('不支持的问题'), undefined)
  for (const choices of Object.values(suggestions)) for (const q of choices) assert.ok(intent(q), q)
})
test('saved settings survive reopening without storing text or metrics and fail safely', () => {
  const cache = new Map()
  const storage = { getItem: (k) => cache.get(k) ?? null, setItem: (k, v) => cache.set(k, v) }
  const view = change(initial, 'cross')
  storeTopic(storage, { ...view, draft: 'secret' })
  storeTopic(storage, view)
  const saved = readTopics(storage)
  assert.equal(saved.length, 1)
  assert.deepEqual(saved[0], view)
  assert.doesNotMatch(cache.get(topicsKey), /secret|8\.58|运营支持部/)
  cache.set(topicsKey, '[{"chart":"<invalid>"}]')
  assert.deepEqual(readTopics(storage), [])
  cache.set(topicsKey, 'x')
  assert.deepEqual(readTopics(storage), [])
  assert.throws(
    () =>
      storeTopic(
        {
          ...storage,
          setItem() {
            throw Error('quota')
          },
        },
        view,
      ),
    /quota/,
  )
})

test('organization hours renders live controls and six states as data-driven content', async () => {
  const { buildSync } = await import('esbuild')
  const { createRequire } = await import('node:module')
  const { runInNewContext } = await import('node:vm')
  const { createElement: h } = await import('react')
  const { renderToStaticMarkup: render } = await import('react-dom/server')
  const code = buildSync({
    entryPoints: ['src/HoursCharts.tsx'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    external: ['react', 'react/jsx-runtime'],
    write: false,
  }).outputFiles[0].text
  const mod = { exports: {} }
  runInNewContext(code, { module: mod, require: createRequire(import.meta.url) })
  let layout = initial
  for (const [action, expected] of [
    ['reset', '每日有效记录'],
    ['peak', '早 2 分钟'],
    ['heat', '当天无记录'],
    ['end', '每日平均下班时间'],
    ['cross', '团队工时明细'],
    ['reset', '每日有效记录'],
  ]) {
    layout = change(layout, action)
    const markup = render(
      h(mod.exports.HoursCharts, {
        layout,
        run: () => {},
        picked: null,
        pick: () => {},
        menu: null,
        popup: () => {},
      }),
    )
    assert.ok(markup.includes(expected), action)
    if (action === 'end') assert.match(markup, /热力图[^]*?8\.58[^]*?下班时间/)
    if (action === 'cross') assert.match(markup, /保存为专题/)
    if (action === 'reset') assert.doesNotMatch(markup, /团队工时明细/)
  }
})
