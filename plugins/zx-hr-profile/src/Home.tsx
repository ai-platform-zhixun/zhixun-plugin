import { useState, type ReactNode } from 'react'
import { type Kind } from './model'
import { daily, stats } from './attendance'
import { meanings } from './demo-catalog'
import { catalogPlans, recipeOf, scopeRows } from './demo-rules'
import { derive } from './tag-condition'
import { dimensions } from './portrait-tags'
const paths = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  user: 'M16.5 7.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM4.5 21c0-8.7 15-8.7 15 0',
  group:
    'M13.5 7.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20c0-8.6 14.6-8.6 14.6 0M16.8 4.4c3.8.8 3.8 5.7 0 6.5m1.1 4c2.5.7 3.8 2.4 3.8 5',
  ai: 'M10 5Q11.6 12 18.7 13.6Q11.5 15.1 10 22Q8.4 15 1.5 13.6Q8.4 12 10 5ZM18.5 1.5Q19.1 5 22.5 5.5Q19 6.1 18.5 9.5Q18 6 14.5 5.5Q18 5 18.5 1.5Z',
}
const I = ({ k, size = 24 }: { k: keyof typeof paths; size?: number }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    strokeWidth="1.65"
    stroke="currentColor"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={k === 'arrow' ? 'vw-welcome-arrow' : ''}
  >
    <path d={paths[k]} />
  </svg>
)
const entries = {
  组织: { label: '组织画像', icon: 'group', detail: '看组织结构、人员配置、能力与投入' },
  员工: { label: '员工画像', icon: 'user', detail: '从花名册查看员工履历、能力与成果' },
  引擎: { label: 'AI 分析引擎', icon: 'ai', detail: '' },
} as const

function Entry({
  kind,
  active,
  preview,
  start,
}: {
  kind: keyof typeof entries
  active: boolean
  preview: () => void
  start: () => void
}) {
  const { label, icon, detail } = entries[kind]
  return (
    <button
      type="button"
      aria-label={label}
      onPointerEnter={preview}
      onFocus={preview}
      onClick={start}
      className="vw-welcome-action"
      data-creation={active ? 'single' : 'group'}
    >
      <span className="vw-welcome-action-icon">
        <I k={icon} />
      </span>
      <span>
        <strong>{label}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <I k="arrow" />
    </button>
  )
}

function Block({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <section className="part" data-visual={name}>
      <div className="ph">
        <h3>{name}</h3>
        {note && <span>{note}</span>}
      </div>
      {children}
    </section>
  )
}
function Hours({ emp }: { emp: boolean }) {
  const rows = daily(emp)
  const series = rows.map((r) => r.hours)
  const x = (i: number) => 6 + (252 * i) / (rows.length - 1)
  const y = (v: number) => 52 - (v - 7.3) * 29
  return (
    <Block name={emp ? '工作投入' : '工时投入'} note="日均在岗">
      <div className="hline">
        <strong>{stats(rows)?.hours}</strong> 小时<span>12 月</span>
      </div>
      <svg className="minitrend" width="100%" viewBox="0 0 264 58" preserveAspectRatio="none">
        <defs>
          <linearGradient id="hr-home-gradient" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#78bcff" stopOpacity=".27" />
            <stop offset="1" stopColor="#78bcff" stopOpacity=".01" />
          </linearGradient>
        </defs>
        <path d="M6 33H258M132 2V56" stroke="#678cb7" strokeDasharray="3 4" />
        {series.map((v, i) => {
          if (v === null) return null
          const prev = series[i - 1]
          return (
            <g key={i}>
              {prev != null && (
                <>
                  <polygon
                    points={[
                      [x(i - 1), 56],
                      [x(i - 1), y(prev)],
                      [x(i), y(v)],
                      [x(i), 56],
                    ].join(' ')}
                    fill="url(#hr-home-gradient)"
                  />
                  <line x1={x(i - 1)} y1={y(prev)} x2={x(i)} y2={y(v)} stroke="#94d0ff" strokeWidth={2.7} />
                </>
              )}
              <circle
                cx={x(i)}
                cy={y(v)}
                r={i === series.length - 1 ? 4.1 : 2.8}
                fill={i === series.length - 1 ? '#ffa27b' : 'var(--welcome-card)'}
                stroke="#94d0ff"
                strokeWidth="2"
              />
            </g>
          )
        })}
      </svg>
      <div className="endpoints">
        <span>12/7</span>
        <span>12/19</span>
      </div>
    </Block>
  )
}
function Mix() {
  return (
    <Block name="组织结构" note="2 个团队">
      <div className="mix">
        <div className="donut">
          <svg viewBox="0 0 110 110" width="100%">
            <circle cx="55" cy="55" r="47" stroke="#86dfbc" fill="none" strokeWidth="11" />
            <circle
              cx="55"
              cy="55"
              r="47"
              stroke="#8fb9f1"
              fill="none"
              strokeWidth="11"
              strokeDasharray="135.35 295.31"
              transform="rotate(-90,55,55)"
            />
          </svg>
          <div>
            24<small> 人</small>
          </div>
        </div>
        <div className="legend">
          {['交付组', '运行组'].map((a, i) => (
            <div key={a}>
              <i style={{ background: i ? '#86dfbc' : '#8fb9f1' }} />
              {a}
              <b>{i ? 13 : 11} 人</b>
            </div>
          ))}
        </div>
      </div>
    </Block>
  )
}
function Rows({
  name,
  note,
  data,
  bars = false,
}: {
  name: string
  note: string
  data: [string, string, number?][]
  bars?: boolean
}) {
  return (
    <Block name={name} note={note}>
      <div className="rows">
        {data.map(([k, v, c], i) => (
          <div className="datum" key={k}>
            {!bars && (
              <i
                style={{
                  background: ['#89dfbc', '#8fb9f1', data.length === 4 ? '#ff956f' : '#f3cd7a', '#f3cd7a'][i],
                }}
              />
            )}
            <span>{k}</span>
            {bars && (
              <div className="track">
                <b
                  style={{
                    width: c + '%',
                    background: ['#89dfbc', '#8fb9f1', data.length === 4 ? '#ff956f' : '#f3cd7a', '#f3cd7a'][i],
                  }}
                />
              </div>
            )}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
    </Block>
  )
}
function Career() {
  return (
    <Block name="关键历练" note="2 个部门">
      <div className="rows steps">
        {[
          ['2021.09', '入职业务部'],
          ['2024.09', '转入运营支持部'],
          ['2025.06', '晋升专业四级'],
        ].map(([t, m]) => (
          <div key={t} className="datum">
            <i />
            <span>{t}</span>
            <strong>{m}</strong>
          </div>
        ))}
      </div>
    </Block>
  )
}
function EnginePreview() {
  const plans = catalogPlans()
  const employee = plans.filter(p => recipeOf(p).stages[p.focus].target === '员工').length
  const counts = meanings.map(kind => plans.filter(p => p.signals[p.focus].kind === kind).length)
  const colors = ['#a5bdd9', '#89dfbc', '#f3cd7a', '#f39898']
  const source = plans.find(p => p.topic === 'portrait:连续优秀人数')
  const rule = source && derive(source, 'welcome', '至少十人连续优秀')
  if (rule?.condition) rule.condition.value = '10'
  const results = rule ? scopeRows(rule) : []
  return (
    <section className="vw-welcome-dashboard full">
      <div className="titleRow"><h2>AI 分析引擎</h2></div>
      <div className="answer">
        <div className="eyebrow"><I k="ai" />标签设计空间</div>
        <p>从数据源定义标签，验证规则后发布任务，追溯每条洞察的生成依据。</p>
      </div>
      <div className="quads">
        <Block name="标签总览" note={dimensions.length + ' 个维度'}>
          <div className="mix">
            <div className="donut">
              <svg viewBox="0 0 110 110" width="100%" fill="none" strokeWidth="11" aria-hidden="true">
                <circle cx="55" cy="55" r="47" stroke="#8fb9f1" />
                <circle cx="55" cy="55" r="47" stroke="#86dfbc" pathLength="100"
                  strokeDasharray={100 * employee / plans.length + ' 100'} transform="rotate(-90 55 55)" />
              </svg>
              <div>{plans.length}<small>个</small></div>
            </div>
            <div className="legend">
              <div><i style={{background:'#8fb9f1'}} />组织<b>{plans.length - employee} 个</b></div>
              <div><i style={{background:'#86dfbc'}} />员工<b>{employee} 个</b></div>
            </div>
          </div>
        </Block>
        <Block name="业务含义" note="标签数量">
          <div className="rows">
            {meanings.map((name,i) => <div key={name} className="datum">
              <span>{name}</span>
              <div className="track"><b style={{width: 100 * counts[i] / Math.max(...counts) + '%', background: colors[i]}} /></div>
              <strong>{counts[i]} 个</strong>
            </div>)}
          </div>
        </Block>
        <Rows name="标签规则" note="条件判定" data={[
          ['引用标签', '连续优秀人数'], ['判定条件', '≥ 10 人'], ['适用对象', '组织'],
        ]} />
        <Block name="验证结果" note={results.length + ' 个组织'}>
          <div className="rows">
            {results.map(row => <div key={row.subject} className="datum">
              <span>{row.subject}</span><strong>{row.values[0]}</strong>
              <span style={{color:row.values[1] === '命中' ? '#89dfbc' : '#bfd4f0'}}>{row.values[1]}</span>
            </div>)}
          </div>
        </Block>
      </div>
    </section>
  )
}
function EmployeePreview() {
  return (
    <section className="vw-welcome-dashboard full">
      <div className="titleRow">
        <h2>员工全景画像</h2>
      </div>
      <div className="answer">
        <div className="eyebrow">
          <I k="ai" />
          基本信息
        </div>
        <p>按姓名或工号查找员工，查看任职与教育背景。</p>
      </div>
      <div className="quads">
        <Career />
        <Rows
          name="360评价"
          note="资格登记"
          data={[
            ['项目管理', '2 项'],
            ['金融业务', '1 项'],
            ['外语', '1 项'],
          ]}
        />
        <Rows
          name="成就信息"
          note="工作成果"
          bars
          data={[
            ['牵头任务', '6 项', 100],
            ['研究报告', '4 份', 67],
            ['参与任务', '3 项', 50],
          ]}
        />
        <Hours emp />
      </div>
    </section>
  )
}
export function Home({ start, dark, engine }: { start: (kind: Kind) => void; dark: boolean; engine?: () => void }) {
  const [selection, preview] = useState<keyof typeof entries>('组织')
  const active = selection === '引擎' && !engine ? '组织' : selection
  return (
    <div className="vw-gallery-shell" data-preview-theme={dark ? 'dark' : 'light'}>
      <main className="vw-gallery-main" data-welcome="">
        <div className="vw-gallery-scroll">
          <div className="vw-gallery-welcome">
            <div className="vw-welcome-intro">
              <h1>人力画像</h1>
              <p>{engine ? '查看组织与员工画像，或进入分析引擎核对数据。' : '选择组织或员工，查看 AI 分析和数据看板。'}</p>
              <div className="vw-welcome-actions">
                {(['组织', '员工'] as const).map((k) => (
                  <Entry
                    key={k}
                    kind={k}
                    active={active === k}
                    preview={() => preview(k)}
                    start={() => start(k)}
                  />
                ))}
                {engine && (
                  <Entry kind="引擎" active={active === '引擎'} preview={() => preview('引擎')} start={engine} />
                )}
              </div>
            </div>
            {active === '引擎' ? (
              <EnginePreview />
            ) : active === '员工' ? (
              <EmployeePreview />
            ) : (
              <section className="vw-welcome-dashboard full">
                <div className="titleRow">
                  <h2>组织全景画像</h2>
                </div>
                <div className="answer">
                  <div className="eyebrow">
                    <I k="ai" />
                    团队概况
                  </div>
                  <p>
                    两个团队共 24 人，运行组比交付组多 2 人。
                    <br />
                    技术支持岗位人数最多，具备应急切换经验的有 1 人。
                  </p>
                </div>
                <div className="quads">
                  <Mix />
                  <Rows
                    name="人员配置"
                    note="岗位分布"
                    bars
                    data={[
                      ['技术支持', '9 人', 100],
                      ['业务分析', '8 人', 89],
                      ['运行保障', '7 人', 78],
                    ]}
                  />
                  <Rows
                    name="组织能力"
                    note="有经验人数"
                    bars
                    data={[
                      ['接口联调', '5 人', 100],
                      ['验收核对', '4 人', 80],
                      ['运行值班', '3 人', 60],
                      ['应急切换', '1 人', 20],
                    ]}
                  />
                  <Hours emp={false} />
                </div>
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
