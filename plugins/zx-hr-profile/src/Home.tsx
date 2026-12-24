import { useSnapshot } from './source'
import { useState, type ReactNode } from 'react'
import { type Kind } from './model'
import { daily, stats } from './attendance'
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
function Entry({
  emp,
  active,
  preview,
  start,
}: {
  emp: boolean
  active: boolean
  preview: () => void
  start: () => void
}) {
  return (
    <button
      type="button"
      aria-label={emp ? '员工画像' : '组织画像'}
      onPointerEnter={preview}
      onFocus={preview}
      onClick={start}
      className="vw-welcome-action"
      data-creation={active ? 'single' : 'group'}
    >
      <span className="vw-welcome-action-icon">
        <I k={emp ? 'user' : 'group'} />
      </span>
      <span>
        <strong>{emp ? '员工画像' : '组织画像'}</strong>
        <small>{emp ? '看个人履历、能力、成果与工作投入' : '看组织结构、人员配置、能力与投入'}</small>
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
            <stop stopColor="#8beac5" stopOpacity=".27" />
            <stop offset="1" stopColor="#8beac5" stopOpacity=".01" />
          </linearGradient>
        </defs>
        <path d="M6 33H258M132 2V56" stroke="#658e7d" strokeDasharray="3 4" />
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
                  <line x1={x(i - 1)} y1={y(prev)} x2={x(i)} y2={y(v)} stroke="#92e7c6" strokeWidth={2.7} />
                </>
              )}
              <circle
                cx={x(i)}
                cy={y(v)}
                r={i === series.length - 1 ? 4.1 : 2.8}
                fill={i === series.length - 1 ? '#9cf0cd' : 'var(--welcome-card)'}
                stroke="#92e7c6"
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
                  background: ['#89dfbc', '#8fb9f1', data.length === 4 ? '#b9abd9' : '#edc38a', '#edc38a'][
                    i
                  ],
                }}
              />
            )}
            <span>{k}</span>
            {bars && (
              <div className="track">
                <b
                  style={{
                    width: c + '%',
                    background: [
                      '#89dfbc',
                      '#8fb9f1',
                      data.length === 4 ? '#b9abd9' : '#edc38a',
                      '#edc38a',
                    ][i],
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
function Preview({ emp }: { emp: boolean }) {
  return (
    <section className="vw-welcome-dashboard full">
      <div className="titleRow">
        <h2>{emp ? '员工全景画像' : '组织全景画像'}</h2>
      </div>
      <div className="answer">
        <div className="eyebrow">
          <I k="ai" size={20} />
          AI 综合分析
        </div>
        <p>
          {emp ? (
            <>
              入职 5 年，先后在业务部和运营支持部任职。
              <br />
              近两年考核均为优秀，近三年获奖 <b>3 次</b>。
            </>
          ) : (
            <>
              两个团队共 <b>24 人</b>，当前在岗 21 人。
              <br />
              <b>16 人</b>登记专业资格，20 人有测评记录。
            </>
          )}
        </p>
      </div>
      <div className="quads">
        {emp ? (
          <>
            <Career />
            <Rows
              name="能力素质"
              note="专业资格"
              data={[
                ['专业职称', '工程师'],
                ['系统集成', '2023 年登记'],
                ['数据分析', '2025 年登记'],
              ]}
            />
            <Rows
              name="成就信息"
              note="今年"
              data={[
                ['研究文稿', '2 项', 50],
                ['签报记录', '4 项', 100],
                ['团队获奖', '1 项', 25],
              ]}
              bars
            />
          </>
        ) : (
          <>
            <Mix />
            <Rows
              name="人员配置"
              note="岗位分布"
              data={[
                ['技术支持', '9 人', 90],
                ['业务分析', '8 人', 80],
                ['运行保障', '7 人', 70],
              ]}
              bars
            />
            <Rows
              name="组织能力"
              note="资格登记"
              data={[
                ['系统集成', '8 人', 100],
                ['数据分析', '6 人', 75],
                ['信息安全', '5 人', 62.5],
              ]}
              bars
            />
          </>
        )}
        <Hours emp={emp} />
      </div>
    </section>
  )
}
export function Home({ start, dark }: { start: (kind: Kind) => void; dark: boolean }) {
  const { data: x, failed } = useSnapshot([], true)
  const [kind, preview] = useState<Kind>('组织')
  return (
    <div className="vw-gallery-shell" data-preview-theme={dark ? 'dark' : 'light'}>
      <main className="vw-gallery-main" data-welcome="">
        <div className="vw-gallery-scroll">
          <div className="vw-gallery-welcome">
            <div className="vw-welcome-intro">
              <h1>人力画像</h1>
              <p>选择组织或员工，查看 AI 分析和数据看板。</p>
              <div className="vw-welcome-actions">
                {(['组织', '员工'] as const).map((k) => (
                  <Entry
                    key={k}
                    emp={k === '员工'}
                    active={kind === k}
                    preview={() => preview(k)}
                    start={() => start(k)}
                  />
                ))}
              </div>
            </div>
            {kind === '员工' ? (
              <Preview emp />
            ) : (
              <section className="vw-welcome-dashboard full">
                <div className="titleRow">
                  <h2>组织全景画像</h2>
                </div>
                <div className="answer">
                  <div className="eyebrow">
                    <I k="ai" size={20} />
                    WeKnora · 集团整体
                  </div>
                  <p>
                    {x ? (
                      <>
                        {x.count} 人在册，{x.status['在岗'] ?? 0} 人在岗。
                        <br />
                        本期有 {x.weeks} 个有效人周，人均周工时 {x.hours ?? '—'} 小时。
                      </>
                    ) : failed ? (
                      '暂时无法读取组织数据'
                    ) : (
                      '正在读取组织数据'
                    )}
                  </p>
                </div>
                {x && (
                  <div className="quads">
                    <Rows
                      name="组织结构"
                      note="在册"
                      data={Object.entries(x.education)
                        .slice(0, 4)
                        .map(([k, v]) => [k, v + ' 人', (v * 100) / x.count])}
                      bars
                    />
                    <Rows
                      name="人员配置"
                      note="当前"
                      data={Object.entries(x.status).map(([k, v]) => [k, v + ' 人'])}
                    />
                    <Rows
                      name="组织能力"
                      note=""
                      data={[
                        ['有资格登记', x.qualified + ' 人'],
                        ['360 测评', x.reviews + ' 人'],
                        ['研究文稿', x.reports + ' 份'],
                      ]}
                    />
                    <Rows
                      name="工时投入"
                      note=""
                      data={[
                        ['人均周工时', (x.hours ?? '—') + ' 小时'],
                        ['平均下班', x.end ?? '—'],
                        ['年内出差', (x.trips ?? '—') + ' 次'],
                      ]}
                    />
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
