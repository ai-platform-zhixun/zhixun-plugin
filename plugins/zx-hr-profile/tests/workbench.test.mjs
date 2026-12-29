import { buildSync } from 'esbuild'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { dimensions, matchQuestion, prompts, summary } from '../src/model.ts'

test('RC2 client factory registers standalone main and optional launcher, releases both', () => {
  const entries = new Map(),
    disposers = []
  let drawer = false,
    watch,
    style,
    plugin
  const body = { hasAttribute: () => false }
  const document = {
    documentElement: { style: {} },
    body,
    head: { append: (n) => (style = n) },
    createElement: () => ({
      dataset: {},
      remove() {
        style = null
      },
    }),
  }
  const require = createRequire(import.meta.url)
  const window = {
    addEventListener() {}, removeEventListener() {},
    __ModuleLoader__: {
      load({ id, factory }) {
        assert.equal(id, 'zx-hr-profile')
        plugin = factory((dep) => {
          assert.ok(['react', 'react/jsx-runtime'].includes(dep))
          return require(dep)
        })
        assert.equal(plugin.name, id)
      },
    },
  }
  runInNewContext(readFileSync('dist/client.js', 'utf8'), { window, document, queueMicrotask, setTimeout, clearTimeout, navigator: { userAgent: 'Chrome/86.0' } })
  globalThis.document = document
  try {
    plugin.apply({
      slots: {
        inject: (_, fn) => fn(),
        register: (o, c) => {
          assert.ok(!entries.has(o.name))
          entries.set(o.name, [o, c])
          return () => entries.delete(o.name)
        },
      },
      effect(fn) {
        disposers.push(fn())
      },
      get: (k) =>
        drawer && k === 'worktableDrawer' ? { hasPanel: (key) => key === plugin.name } : undefined,
      on: (_, fn) => {
        watch = fn
        return () => {
          watch = null
        }
      },
      layout: { selectPanel() {} },
    })
    assert.equal(entries.get('main')[0].key, 'zx-hr-profile')
    assert.equal(entries.get('sidebar.panellist')[0].label, '人力画像工作台')
    const home = renderToStaticMarkup(createElement(entries.get('main')[1]))
    for (const label of ['组织画像', '员工画像', '人力知识库', '选择组织']) assert.match(home, new RegExp(label))
    assert.doesNotMatch(home, /本月关注|集团趋势|在册人数|AI 分析引擎|团队概况|组织全景画像|两个团队共 24 人/)
    assert.doesNotMatch(home, /设计样稿|合成数据|业务中心 · 运营支持部/)
    assert.ok(style.textContent.includes('.zx-hr'))
    // The three entry points share one offline image. Labels remain selectable UI text.
    assert.equal((home.match(/class="hp-entry"/g) ?? []).length, 3)
    assert.doesNotMatch(home, /hp-art|<h1><span>/)
    for (const label of ['查看集团', '打开花名册', '浏览知识库']) assert.ok(home.includes('>' + label + '<'))
    const image = readFileSync(new URL('../src/entry-light.png', import.meta.url)).toString('base64')
    assert.equal(style.textContent.split('data:image/png;base64,' + image).length, 2)
    drawer = true
    watch('worktableDrawer')
    assert.equal(entries.size, 1)
    drawer = false
    watch('worktableDrawer')
    watch('worktableDrawer')
    assert.equal(entries.size, 2)
  } finally {
    disposers.reverse().forEach((fn) => fn())
    delete globalThis.document
  }
  assert.equal(entries.size, 0)
  assert.equal(watch, null)
  assert.equal(style, null)
})

test('all nine questions resolve to their own analysis, no unrelated answers', () => {
  assert.deepEqual(dimensions, {
    组织: ['组织结构', '人员配置', '组织能力', '工时投入'],
    员工: ['基本信息', '关键历练', '能力素质', '成就信息', '工作投入'],
  })
  for (const [kind, sections] of Object.entries(dimensions)) {
    for (const section of sections) {
      assert.equal(matchQuestion(kind, prompts[section][0]), section)
      assert.ok(summary(section, kind).every(Boolean))
    }
    assert.equal(matchQuestion(kind, '今天天气'), undefined)
  }
  assert.equal(matchQuestion('组织', '部门工作时长'), '工时投入')
  assert.equal(matchQuestion('员工', '近三年的奖项'), '成就信息')
})
test('attendance uses valid records, independent recorded hours and no invented weeks', async () => {
  const { daily, stats, clock } = await import('../src/attendance.ts')
  const rows = [
    { n: 3, start: 510, end: 1080, hours: 8 },
    { n: 1, start: 529, end: 1100, hours: 7 },
  ]
  assert.equal(stats(rows).start, '08:34')
  assert.equal(stats(rows).hours, '7.75')
  assert.equal(stats([]), null)
  assert.equal(stats(daily(true)).n, 10)
  assert.equal(stats(daily(false)).n, 235)
  assert.match(summary('工作投入', '员工')[0], /8.90 小时，比日均多 0.79 小时/)
  assert.match(summary('工时投入', '组织')[0], /8.58 小时，比日均多 0.46 小时/)
  assert.match(summary('工作投入', '员工')[1], /18:42/)
  assert.match(summary('工时投入', '组织')[1], /18:32/)
  assert.equal(clock(1085), '18:05')
  assert.equal(daily(true).filter((r) => !r.n).length, 1)
  assert.equal(matchQuestion('员工', '上下班时间变化'), '工作投入')
  assert.equal(matchQuestion('组织', '概览'), '概览')
  assert.equal(matchQuestion('组织', '全部信息'), '全部信息')
})
test('Profile uses a single dimension ribbon without an intermediate overlay', () => {
  const code = readFileSync('dist/client.js', 'utf8')
  assert.equal(code.includes('hr-mask'), false, 'unexpected object picker between home and profile')
  assert.ok(code.includes('profile-ribbon'))
  assert.doesNotMatch(code, /qx-ribbon|qx-utils|qx-tools/)
})

test('profile canvas uses the approved dual-theme layout', () => {
  const code = readFileSync('dist/client.js', 'utf8')
  for (const name of ['hr-dimensions', 'hr-overview', 'hr-series']) assert.ok(code.includes(name), name)
  assert.ok(!code.includes('hr-tools'))
})

function renderModule(entry) {
  const code = buildSync({
    entryPoints: [entry],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    define: { 'process.env.NODE_ENV': JSON.stringify('test') },
    external: ['react', 'react/jsx-runtime'],
    jsx: 'automatic',
    loader: { '.png': 'dataurl' },
    write: false,
  }).outputFiles[0].text
  const module = { exports: {} }
  runInNewContext(code, { module, queueMicrotask, require: createRequire(import.meta.url) })
  return module
}

test('Home is a direct organization picker without headcount or analytics', () => {
  const { OrganizationDesk } = renderModule('src/OrganizationDesk.tsx').exports
  const x={count:1532,path:[],tags:[],units:[{label:'集团本部',count:372},{label:'飞创公司',count:435}],
    structure:[[{label:'信息科技二部',count:52,index:7}],[{label:'智能产品部',count:22,index:6}]]}
  const html=renderToStaticMarkup(createElement(OrganizationDesk,{x,enter(){}}))
  assert.equal((html.match(/class="hp-unit"/g)??[]).length,2)
  assert.ok(html.includes('data-tree="false"')&&!html.includes('class="hp-tree"'))
  for(const label of ['组织结构图','左侧导航','选择组织','进入画像','查看集团画像','查看集团本部画像','查看信息科技二部画像','查看智能产品部画像'])assert.ok(html.includes(label),label)
  assert.doesNotMatch(html,/1,532|1532|372|>52<|个单位|个部门|本月关注|集团趋势|在册人数|工时饱和度/)
})

test('Profile ribbon leads directly to insights and the nine working dimensions', () => {
  const { ProfileRibbon } = renderModule('src/ProfileRibbon.tsx').exports
  const { I } = renderModule('src/Charts.tsx').exports
  const icon = renderToStaticMarkup(createElement(I, { k: 'sparkle', s: 25 }))
  for (const [kind, labels] of Object.entries({
    org: ['智询洞察', '组织结构', '人员配置', '组织能力', '工时投入'],
    person: ['智询洞察', '基本信息', '关键历练', '能力素质', '成就信息', '工作投入'],
  })) {
    const html = renderToStaticMarkup(createElement(ProfileRibbon, {kind, active: 2, insights: true, navigate() {},chat:{open:false,toggle(){}}}))
    assert.ok(html.includes('展开智询') && html.indexOf('展开智询')<html.indexOf('智询洞察'))
    assert.deepEqual(Array.from(html.matchAll(/<span>([^<]+)<\/span>/g), m => m[1]), labels)
    assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1)
    assert.equal((html.match(/<svg/g) ?? []).length, labels.length)
    assert.ok(html.includes(icon + '<span>智询洞察</span>'))
    assert.match(html, /<img [^>]*>智询<\/button>/)
    assert.doesNotMatch(html, /hr-insight-logo/)
    const report = renderToStaticMarkup(createElement(ProfileRibbon, {
      kind, active: 0, insights: true, navigate() {}, dimensionLabels: labels.slice(1),
    }))
    assert.ok(report.includes(icon + '<span>智询洞察</span>'))
    assert.doesNotMatch(report, /<img/)
    assert.doesNotMatch(html,/概览|全部信息|人力资源规划|标签找人/)
    const filtered = renderToStaticMarkup(createElement(ProfileRibbon, {kind, active: 1, insights:false, navigate() {}}))
    assert.doesNotMatch(filtered,/智询洞察|概览|全部信息/)
  }
})

test('Legacy Portrait keeps the dashboard outside the AI ribbon and conversation', () => {
  const module = renderModule('src/Workbench.tsx')
  for (const kind of Object.keys(dimensions)) {
    for (const dim of dimensions[kind]) {
      const reading = renderToStaticMarkup(
        createElement(module.exports.Assistant, {
          kind,
          view: '概览',
          reading: dim,
          open: true,
          board: false,
        }),
      )
      assert.ok(reading.includes(dim + '解读'), dim)
      assert.ok(reading.includes('全部显示'))
      assert.ok(!reading.includes(dim + '常用问题'))
      assert.match(reading, /aria-expanded="false" aria-label="展开推荐问题"/)
      const empty = renderToStaticMarkup(createElement(module.exports.Assistant, {
        kind, view: dim, open: true, board: false,
      }))
      assert.ok(empty.includes(dim + '常用问题'))
      assert.doesNotMatch(empty, /展开推荐问题/)
      assert.ok(!reading.includes('hr-turn'))
    }
    for (const board of [false, true]) {
      const html = renderToStaticMarkup(createElement(module.exports.Portrait, { kind, board }))
      const tabs = html.match(/<div class="ribbon-tabs">([^]*?)<\/div>/)?.[1]
      assert.ok(tabs)
      assert.match(tabs, /传统看板/)
      assert.doesNotMatch(tabs, /员工画像|组织画像|全部信息|hr-dimensions|hr-period/)
      if (board) assert.doesNotMatch(html, /hr-dimensions/)
      else {
        const nav = html.match(/class="hr-canvas"><nav class="hr-dimensions"([^]*?)<\/nav>/)?.[1]
        assert.ok(nav)
        assert.match(nav, /aria-pressed="true">概览/)
        assert.ok(nav.endsWith('全部信息</button>'))
        assert.equal((html.match(/class="hr-glance"/g) ?? []).length, dimensions[kind].length)
        for (const dim of dimensions[kind]) {
          assert.ok(html.includes('aria-label="' + dim + ' AI 解读" aria-expanded="false"'))
          assert.ok(html.includes('aria-label="进入' + dim + '"'))
        }
        assert.ok(!html.includes('查看详情'))
        assert.match(html, /日均在岗/)
        assert.match(html, kind === '员工' ? /需求分析/ : /测评覆盖/)
        assert.match(html, /AI 总述/)
        const full = renderToStaticMarkup(
          createElement(module.exports.Report, { kind, view: '全部信息', board: false }),
        )
        assert.equal((full.match(/AI 总结/g) ?? []).length, dimensions[kind].length)
        assert.match(full, /上班时间变化[^]*下班时间变化/)
        assert.doesNotMatch(full, /近四周|八周|牵头/)
        for (const label of dimensions[kind]) assert.ok(nav.includes(label) && full.includes(label))
      }
      assert.match(html, /data-visual/)
      const identity = html.match(/<section class="identity"[^]*?<\/section>/)?.[0]
      if (kind === '员工' || !board) {
        assert.ok(identity)
        assert.equal((identity.match(/class="hr-stat"/g) ?? []).length, 2)
        const labels =
          kind === '员工'
            ? ['集团工龄', '现岗年限', '所在部门', '直属上级', '最高学历', '所学专业']
            : ['在册人数', '下设团队', '上级组织', '部门负责人', '交付组', '运行组']
        if (kind === '员工' && board) labels.push('上次晋升', '岗位序列')
        for (const name of labels) assert.ok(identity.includes(name), name)
      } else assert.equal(identity, undefined)
      if (board) assert.doesNotMatch(html, /AI |智询|textarea|ribbon-body|ai-panel|hr-glance|hr-reading/)
      else {
        assert.match(html, /ribbon-body[^]*?智询[^]*?AI 总结[^]*?ai-input-box[^]*?identity[^]*?hr-body/)
        for (const dim of dimensions[kind]) assert.ok(html.includes(prompts[dim][0]))
        if (kind === '员工') assert.match(html, /直属上级/)
      }
    }
  }
})

test('each dimension offers its own analysis and supporting visual', async () => {
  const { toolsFor } = await import('../src/model.ts')
  for (const [kind, sections] of Object.entries(dimensions)) {
    const groups = new Set()
    for (const dimension of sections) {
      const tools = toolsFor(kind, dimension)
      assert.equal(tools[0].name, 'AI 总结')
      assert.ok(tools.length >= 3)
      groups.add(tools.map((t) => t.name).join('/'))
      for (const tool of tools.slice(1)) {
        assert.equal(tool.view, dimension)
        assert.ok(tool.focus?.visual && tool.focus.title && tool.focus.detail)
      }
    }
    assert.equal(groups.size, sections.length)
  }
})

test('assistant suggestions follow the canvas and open the same evidence as the ribbon', async () => {
  const { questionsFor, resolveQuestion, toolsFor } = await import('../src/model.ts')
  for (const [kind, dims] of Object.entries(dimensions)) {
    const overview = questionsFor(kind, '全部信息')
    assert.deepEqual(
      overview.map((item) => item.view),
      dims,
    )
    const seen = new Set()
    for (const view of dims) {
      const list = questionsFor(kind, view)
      assert.equal(list.length, 3)
      assert.deepEqual(
        list.map((item) => item.focus),
        toolsFor(kind, view).map((item) => item.focus),
      )
      for (const item of list) {
        assert.equal(item.view, view)
        assert.ok(!seen.has(item.question))
        seen.add(item.question)
        assert.deepEqual(resolveQuestion(kind, item.question), item)
        assert.equal(resolveQuestion(kind, item.question.replace('？', ''))?.focus, item.focus)
      }
    }
  }
  const org = questionsFor('组织', '工时投入')
  assert.ok(org.every(({ question }) => /工时|上下班|打卡/.test(question)))
  assert.equal(org[1].focus.visual, 'trend')
  assert.equal(org[2].focus.visual, 'comparison')
  assert.equal(resolveQuestion('组织', '天气'), undefined)
})

test('信息栏按员工七项、组织三项分开，两个已开放命令只在员工页',()=>{
  const { ProfileRibbon } = renderModule('src/ProfileRibbon.tsx').exports
  for(const kind of ['org','person']){
    for(const [section,expected] of [
      ['员工智能应用',['标签找人','以岗找人','以人找人','以事找人','人才对比','绩效分析','人才盘点']],
      ['组织智能应用',['工作负荷诊断','人力资源规划','人员结构优化']],
      ['通用工具',['人力数据查询','生成图表','上报文件生成']],
    ]){
      const html=renderToStaticMarkup(createElement(ProfileRibbon,{kind,insights:true,navigate(){},active:0,
        common:{section,tool:'',toggle(){},run(){}}}))
      assert.deepEqual(Array.from(html.matchAll(/role="tab"[^>]*>([^<]+)</g),m=>m[1]),['画像','通用工具','员工智能应用','组织智能应用'])
      const nav=html.split('<nav ')[1].split('</nav>')[0]
      assert.deepEqual(Array.from(nav.matchAll(/<span>([^<]+)<\/span>/g),m=>m[1]),expected)
      assert.equal((nav.match(/disabled=""/g)??[]).length,section==='员工智能应用'?5:section==='组织智能应用'?3:0)
    }
  }
})
