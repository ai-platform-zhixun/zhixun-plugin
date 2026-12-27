import { Fragment, useEffect, useId, useRef } from 'react'
import { daily, stats } from './attendance'
import { I, Distribution } from './Charts'
import {
  type Kind,
  type Dimension,
  dimensions,
  summary,
  staff,
  status,
  employeeDetails,
  ratings,
  reviews,
  coverage,
  careerSteps,
} from './model'

const headcount = staff.reduce((sum, [, n]) => sum + n, 0)

function Hours({ employee }: { employee: boolean }) {
  const id = useId()
  const rows = daily(employee)
  const avg = stats(rows)
  if (!avg) return <p>暂无有效记录</p>
  const values = rows.flatMap((r) => (r.hours === null ? [] : [r.hours]))
  const max = Math.max(...values),
    min = Math.min(...values)
  const x = (i: number) => 6 + (i * 248) / Math.max(rows.length - 1, 1)
  const y = (hours: number) => 57 - ((hours - min) / Math.max(max - min, 0.1)) * 47
  return (
    <div className="hr-spark">
      <div>
        日均在岗
        <b>
          {avg.hours}
          <span> 小时</span>
        </b>
      </div>
      <div>
        <svg role="img" aria-label="每日登记在岗时长" viewBox="0 0 260 68" preserveAspectRatio="none">
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--blue)" stopOpacity=".24" />
              <stop offset="1" stopColor="var(--blue)" stopOpacity=".02" />
            </linearGradient>
          </defs>
          <path d="M4 34H256" stroke="var(--grid)" strokeDasharray="4 4" />
          {rows.map(({ date, hours }, i) => {
            if (hours === null) return null
            const previous = rows[i - 1]?.hours
            return (
              <g key={date}>
                {previous != null && (
                  <>
                    <polygon
                      fill={'url(#' + id + ')'}
                      points={[
                        [x(i - 1), 66],
                        [x(i - 1), y(previous)],
                        [x(i), y(hours)],
                        [x(i), 66],
                      ].join(' ')}
                    />
                    <line
                      x1={x(i - 1)}
                      x2={x(i)}
                      y1={y(previous)}
                      y2={y(hours)}
                      stroke="var(--blue)"
                      strokeWidth="2.6"
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                )}
                <circle cx={x(i)} cy={y(hours)} r={hours === max ? 4.4 : 2.8} fill="var(--blue)">
                  <title>{date + ' · ' + hours + ' 小时'}</title>
                </circle>
              </g>
            )
          })}
        </svg>
        <div>
          <span>{rows[0].date}</span>
          <span>{rows[rows.length - 1].date}</span>
        </div>
      </div>
    </div>
  )
}

function Measures({ employee }: { employee: boolean }) {
  const [before, current] = reviews
  const marks = employee
    ? ['需求分析', '沟通协作'].map((name, i) => {
        const score = Number(current[i + 2]),
          change = score - Number(before[i + 2])
        return {
          name,
          value: score + ' 分',
          note: (change > 0 ? '↑ ' : change < 0 ? '↓ ' : '') + Math.abs(change).toFixed(1),
          percent: score * 20,
        }
      })
    : coverage.map(([name, count]) => ({
        name,
        value: count + ' 人',
        note: ((100 * count) / headcount).toFixed(1) + '%',
        percent: (100 * count) / headcount,
      }))
  return (
    <div
      className="hr-measures"
      title={employee ? before[0] + ' 年与 ' + current[0] + ' 年测评对比（5 分制）' : undefined}
    >
      {marks.map(({ name, value, note, percent }) => (
        <div key={name}>
          <span>{name}</span>
          <b>{value}</b>
          <em>{note}</em>
          <div>
            <i style={{ width: percent + '%' }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function Visual({ dim }: { dim: Dimension }) {
  switch (dim) {
    case '组织结构':
      return <Distribution items={staff} />
    case '人员配置':
      return (
        <div className="hr-deployment">
          <div>
            {status.map(([name, count]) => (
              <div key={name}>
                <span>
                  <i />
                  {name}
                </span>
                <b>
                  {count}
                  <span> 人</span>
                </b>
              </div>
            ))}
          </div>
          <div aria-hidden="true">
            {status.map(([name, count]) => (
              <i key={name} style={{ flex: count }} />
            ))}
          </div>
        </div>
      )
    case '组织能力':
    case '360评价':
      return <Measures employee={dim === '360评价'} />
    case '工时投入':
    case '工作投入':
      return <Hours employee={dim === '工作投入'} />
    case '基本信息':
      return (
        <div className="hr-credentials">
          {employeeDetails.slice(0, 3).map(([key, value]) => (
            <div key={key}>
              <span>{key}</span>
              <b>{value}</b>
            </div>
          ))}
        </div>
      )
    case '关键历练':
      return (
        <div className="hr-progress">
          {careerSteps.map(([date, , event]) => (
            <div key={date}>
              <b>{event}</b>
              <i />
              <span>{date}</span>
            </div>
          ))}
        </div>
      )
    case '成就信息':
      return (
        <div className="hr-grades">
          {ratings.map(([year, grade]) => (
            <div key={year}>
              <span>{year}</span>
              <b data-excellent={grade === '优秀'}>{grade}</b>
            </div>
          ))}
        </div>
      )
  }
}

function Reading({
  dim,
  kind,
  show,
  id,
}: {
  dim: Dimension
  kind: Kind
  show: (dim: Dimension) => void
  id: string
}) {
  const panel = useRef<HTMLElement>(null)
  const [headline, detail] = summary(dim, kind)
  useEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [dim])
  return (
    <section ref={panel} id={id} className="hr-reading" aria-label={dim + '解读'}>
      <div>
        <h3>
          <I k="sparkle" s={19} />
          {dim} · AI 总结
        </h3>
        <b>{headline}</b>
        <p>{detail}</p>
      </div>
      <button aria-label={'查看' + dim + '详情'} onClick={() => show(dim)}>
        查看详情
        <I k="right" s={17} />
      </button>
    </section>
  )
}

export function Overview({
  kind,
  show,
  icons,
  opened,
  setOpened,
}: {
  kind: Kind
  show: (dim: Dimension) => void
  icons: Record<Dimension, string>
  opened: Dimension | null
  setOpened: (dim: Dimension | null) => void
}) {
  const group = useId()
  return (
    <div className="hr-overview">
      {dimensions[kind].map((dim) => {
        const active = opened === dim
        const id = group + dim
        return (
          <Fragment key={dim}>
            <section className="hr-glance" data-visual={dim} data-active={active}>
              <header>
                <h3>
                  <button aria-label={'进入' + dim} onClick={() => show(dim)}>
                    <I k={icons[dim]} s={21} />
                    {dim}
                    <I k="right" s={17} />
                  </button>
                </h3>
                <button
                  className="hr-reveal"
                  aria-label={dim + ' AI 解读'}
                  aria-expanded={active}
                  aria-controls={active ? id : undefined}
                  onClick={() => setOpened(active ? null : dim)}
                >
                  <I k="sparkle" s={18} />
                  AI 解读
                  <I k="arrow" s={17} />
                </button>
              </header>
              <div className="hr-glance-figure">
                <Visual dim={dim} />
              </div>
            </section>
            {active && <Reading id={id} dim={dim} kind={kind} show={show} />}
          </Fragment>
        )
      })}
    </div>
  )
}
