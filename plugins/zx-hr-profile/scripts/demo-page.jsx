import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SnapshotProvider, ScopePage, request } from '../src/Scope'
import { OverviewEntry } from '../src/overview-entry'
import { ModelProvider } from '../src/ModelPicker'
import { standard, styles } from '../src/studio'
import { pageSkills } from '../src/methods'
import { media } from '../src/stream'
import { employeePage, organizationPage } from './demo-content'

const samples = JSON.parse(document.querySelector('#samples').textContent)
const employee = samples['person/core'].person.基本信息.工号
const entry = new OverviewEntry(request)
const orgKey = (path) => 'org' + path.join('.')
const sampleKey = (body) =>
  body.employee ? (body.employee === employee ? 'person' : 'unknown') : orgKey(body.path ?? [])
const json = (v) => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } })
const reading = (body) => {
  const kind = body.scope.employee ? 'person' : 'org'
  const tab = body.tab >= (kind === 'org' ? 5 : 6) ? 0 : body.tab
  const base = sampleKey(body.scope)
  const page = (body.scope.employee ? employeePage : organizationPage)(
    samples[base + '/core'],
    tab,
    false,
    body.audience?.startsWith('hr') ?? false,
    {},
  )
  const keys = body.focus?.length ? body.focus : standard(kind, tab).order
  const mode = Object.keys(styles).find((k) => body.question.includes(styles[k])) ?? 'table'
  return {
    title: page.title.slice(0, 38),
    analysis: page.note.slice(0, 84),
    advice: page.action.slice(0, 65),
    sources: keys,
    cards: keys.map((id) => ({ id, mode })),
    skills: pageSkills(kind, tab),
    terms: [],
    panels: body.panels?.map((ref) => {
      const [t, full, i, j] = ref.split('.').map(Number)
      const detail = (
        kind === 'org'
          ? ['staffing', 'structure', 'staffing', 'capability', 'workload']
          : ['effort', 'basic', 'career', 'competency', 'achievement', 'effort']
      )[t]
      return (
        (body.scope.employee ? employeePage : organizationPage)(
          samples[base + '/core'],
          t,
          !!full,
          body.audience?.startsWith('hr') ?? false,
          samples[base + '/' + detail]?.facts ?? {},
        ).sections[i]?.cards[j]?.title ?? '离线示例'
      )
    }),
  }
}
window.fetch = async (url, options) => {
  if (url !== 'api/zx-hr-profile/v1') throw Error('Offline demo')
  const body = JSON.parse(options.body)
  if (body.op === 'models')
    return json([{ provider: 'demo', model: 'example', label: '离线示例', group: '页面演示', primary: true }])
  if (body.op === 'generate') {
    const result = reading(body)
    if (options.headers.Accept === media)
      return new Response(JSON.stringify({ kind: 'done', result }) + '\n', { headers: { 'content-type': media } })
    return json(result)
  }
  const item = samples[sampleKey(body) + '/' + (body.detail ?? (body.roster ? 'roster' : 'core'))]
  if (body.op || body.find || body.tags?.length || !item) {
    return new Response('null', { status: 404 })
  }
  return json(item)
}
const items = [
  ['集团', []],
  ['本部', [1]],
  ['交易部', [1, 9]],
  ['商品一部', [1, 1]],
  ['子公司', [2]],
  ['员工画像', null],
]
function Demo() {
  const [choice, pick] = useState(0)
  const [dark, theme] = useState(false)
  const [nonce, reset] = useState(0)
  const path = items[choice][1]
  const initial = path ? { path, tags: [] } : { path: [], tags: [], employee }
  return (
    <>
      <header id="demo-bar">
        <strong>人力画像</strong>
        {items.map(([name], i) => (
          <button
            key={name}
            aria-pressed={choice === i}
            onClick={() => {
              pick(i)
              reset(nonce + 1)
            }}
          >
            {name}
          </button>
        ))}
        <span>离线演示 · 拟真样本与示例解读</span>
        <button onClick={() => theme(!dark)}>{dark ? '浅色' : '深色'}</button>
      </header>
      <div id="surface">
        <SnapshotProvider entry={entry}>
          <div className="zx-hr" data-dark={dark}>
            <ModelProvider>
              <ScopePage
                key={nonce}
                person={!path}
                initial={initial}
                back={() => {
                  pick(0)
                  reset(nonce + 1)
                }}
              />
            </ModelProvider>
          </div>
        </SnapshotProvider>
      </div>
    </>
  )
}
createRoot(document.querySelector('#demo')).render(<Demo />)
