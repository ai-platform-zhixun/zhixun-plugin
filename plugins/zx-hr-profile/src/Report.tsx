import { type ReactNode } from 'react'
import { Bars, Box, Career, I, Info, Ring, Tiles } from './Charts'
import { clock, daily, stats, week, deptWeek } from './attendance'
import {
  type Kind,
  type Dimension,
  type View,
  type Focus,
  dimensions,
  summary,
  staff,
  status,
  jobs,
  tenure,
  moves,
} from './model'

const icons: Record<Dimension, string> = {
  组织结构: 'tree',
  人员配置: 'people',
  组织能力: 'layers',
  工时投入: 'clock',
  基本信息: 'user',
  关键历练: 'work',
  能力素质: 'layers',
  成就信息: 'medal',
  工作投入: 'clock',
}

function Insight({ label, lines: [title, detail] }: { label: string; lines: [string, string] }) {
  return (
    <section className="hr-summary">
      <div>
        <div className="hr-aicolor">
          <I k="sparkle" />
          {label}
        </div>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
    </section>
  )
}

function Facts({
  title,
  rows,
  sub,
  icon = 'report',
}: {
  title: string
  rows: [string, string][]
  sub?: string
  icon?: string
}) {
  return (
    <Box name={title} icon={icon} sub={sub}>
      {rows.map(([k, v]) => (
        <div className="kv" key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
    </Box>
  )
}
function Table({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <div className="hr-records">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((v, i) => (
                <td key={columns[i]}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type Series = ReturnType<typeof daily>
function PunchChart({ rows, field, mean }: { rows: Series; field: 'start' | 'end'; mean: string }) {
  const first = field === 'start'
  const title = first ? '上班时间变化' : '下班时间变化'
  const color = first ? 'var(--blue)' : 'var(--jade)'
  const values = rows.flatMap((r) => (r[field] === null ? [] : [r[field]]))
  const lo = Math.floor(Math.min(...values) / 10) * 10
  const step = Math.max(5, Math.ceil((Math.max(...values) - lo) / 15) * 5)
  const x = (i: number) => 54 + (298 * i) / Math.max(rows.length - 1, 1)
  const y = (v: number) => 131 - (36 * (v - lo)) / step
  const ticks = [0, 1, 2, 3].map((i) => lo + i * step)
  return (
    <Box name={title} icon="clock" sub={'平均 ' + mean}>
      <svg role="img" aria-label={title + '，平均 ' + mean} className="hr-series" viewBox="0 0 376 166">
        {ticks.map((t) => (
          <g key={t}>
            <text x="0" y={y(t) + 5}>
              {clock(t)}
            </text>
            <path d={'M50 ' + y(t) + 'H358'} stroke="var(--grid)" strokeDasharray="4 3" />
          </g>
        ))}
        {rows.map((r, i) => {
          const value = r[field],
            prev = rows[i - 1]?.[field]
          return (
            <g key={r.date}>
              {((i % 3 === 0 && i < rows.length - 2) || i === rows.length - 1) && (
                <text x={x(i)} y={158} textAnchor="middle">
                  {r.date}
                </text>
              )}
              {value === null ? (
                <text x={x(i)} y={82} textAnchor="middle">
                  缺
                </text>
              ) : (
                <>
                  {prev != null && (
                    <line
                      x1={x(i - 1)}
                      y1={y(prev)}
                      x2={x(i)}
                      y2={y(value)}
                      stroke={color}
                      strokeWidth={2.7}
                    />
                  )}
                  <circle
                    cx={x(i)}
                    cy={y(value)}
                    r={4}
                    fill={color}
                    stroke="var(--surface)"
                    strokeWidth={1.5}
                  >
                    <title>{r.date + ' ' + clock(value) + ' · ' + r.n + ' 条'}</title>
                  </circle>
                </>
              )}
            </g>
          )
        })}
      </svg>
    </Box>
  )
}
function TimeAnalysis({ emp, compare }: { emp: boolean; compare: boolean }) {
  const rows = daily(emp),
    mean = stats(rows)
  if (!mean) return <p>暂无有效考勤记录</p>
  const comparison = (
    <div className="hr-grid">
      <Facts
        title={emp ? '个人与部门周工时' : '组间人均周工时'}
        icon="compare"
        sub={week.period}
        rows={
          emp
            ? [
                ['本人', week.personal.toFixed(1) + ' 小时'],
                ['部门人均', deptWeek.toFixed(1) + ' 小时'],
                ['有效样本', '20 人周'],
              ]
            : [
                ['交付组 · 10 人周', week.delivery + ' 小时'],
                ['运行组 · 10 人周', week.operations + ' 小时'],
                ['部门人均', deptWeek.toFixed(1) + ' 小时'],
              ]
        }
      />
      <Facts
        title="出差与休假"
        icon="calendar"
        sub="2026 年累计"
        rows={[
          ['已完成出差', emp ? '6 次' : '68 次'],
          ['已批准休假', emp ? '8 天' : '182 人天'],
          ['其中年休假', emp ? '5 天' : '119 人天'],
        ]}
      />
    </div>
  )
  return (
    <>
      {compare && comparison}
      <Tiles
        items={[
          [emp ? '日均在岗' : '人均每日在岗', mean.hours + ' 小时', '按登记时长统计'],
          ['有效打卡', mean.n + ' 条', '12 月 7 日至 19 日'],
          [
            '完整周工时',
            (emp ? week.personal : deptWeek).toFixed(1) + ' 小时',
            week.period + ' · ' + (emp ? '本人' : '人均'),
          ],
        ]}
      />
      <div className="hr-grid">
        <PunchChart rows={rows} field="start" mean={mean.start} />
        <PunchChart rows={rows} field="end" mean={mean.end} />
      </div>
      <details className="hr-log">
        <summary>
          逐日考勤明细<span>2026 年 12 月</span>
        </summary>
        <Table
          columns={[
            '日期',
            '有效记录',
            emp ? '上班' : '平均上班',
            emp ? '下班' : '平均下班',
            emp ? '在岗时长' : '人均在岗时长',
          ]}
          rows={rows.map((r) => [
            r.date,
            String(r.n),
            r.start === null ? '—' : clock(r.start),
            r.end === null ? '—' : clock(r.end),
            r.hours === null ? '—' : r.hours.toFixed(2) + ' 小时',
          ])}
        />
        <p>
          仅统计应出勤日的有效非夜班记录，缺卡不补零。周工时只计算记录完整的人周，本期仅覆盖一个完整自然周。
        </p>
      </details>
      {!compare && comparison}
    </>
  )
}

function Evidence({ dim, focus }: { dim: Dimension; focus?: Focus['visual'] }) {
  function pair(a: ReactNode, b: ReactNode, reverse = false) {
    return (
      <div className="hr-grid">
        {reverse ? b : a}
        {reverse ? a : b}
      </div>
    )
  }
  switch (dim) {
    case '组织结构':
      return (
        <>
          {pair(
            <Ring title="团队构成" items={staff} />,
            <Bars title="本年人员变动" items={moves} />,
            focus === 'changes',
          )}
          {pair(
            <Bars title="集团工龄" items={tenure} />,
            <Bars
              title="年龄分布"
              items={[
                ['30 岁以下', 3, 0],
                ['30 至 39 岁', 11, 1],
                ['40 至 49 岁', 8, 2],
                ['50 岁及以上', 2, 3],
              ]}
            />,
          )}
          {pair(
            <Ring
              title="学历分布"
              items={[
                ['本科', 9, 0],
                ['硕士', 12, 1],
                ['博士', 2, 2],
                ['未登记', 1, 3],
              ]}
            />,
            <Bars
              title="专业分布"
              items={[
                ['信息技术', 10, 0],
                ['经济管理', 7, 1],
                ['其他', 5, 2],
                ['未登记', 2, 3],
              ]}
            />,
          )}
          <Bars
            title="职级分布"
            items={[
              ['管理序列', 3, 2],
              ['专业三级', 8, 0],
              ['专业四级', 10, 1],
              ['其他职级', 3, 3],
            ]}
          />
        </>
      )
    case '人员配置':
      return (
        <>
          <Tiles
            items={[
              ['在册人数', '24 人', '2 个团队'],
              ['当前在岗', '21 人', '占比 87.5%'],
              ['未打卡', '0 人', '抽调另计 0 人'],
            ]}
          />
          {pair(
            <Ring title="出勤状态" items={status} />,
            <Bars title="岗位分布" items={jobs} />,
            focus === 'positions',
          )}
          <Box name="人员变动与计划" icon="calendar" sub="2026 年">
            <Table
              columns={['团队', '轮岗调入', '已晋升', '待轮岗', '三年内预计退休']}
              rows={[
                ['交付组', '1 人', '1 人', '2 人', '0 人'],
                ['运行组', '1 人', '0 人', '3 人', '1 人'],
              ]}
            />
          </Box>
        </>
      )
    case '组织能力':
      return (
        <>
          {pair(
            <Bars
              title="专业资格登记"
              items={[
                ['系统集成', 8, 0],
                ['数据分析', 6, 1],
                ['信息安全', 5, 2],
              ]}
              sub="去重 16 人"
            />,
            <Ring
              title="测评覆盖"
              items={[
                ['有记录', 20, 0],
                ['无记录', 4, 3],
              ]}
            />,
            focus === 'backup',
          )}
          {pair(
            <Ring
              title="2025 年考核"
              items={[
                ['优秀', 6, 1],
                ['良好', 13, 0],
                ['合格', 3, 2],
                ['未登记', 2, 3],
              ]}
            />,
            <Facts
              title="成果记录"
              sub="2026 年"
              rows={[
                ['签报', '32 条'],
                ['研究文稿', '14 篇'],
                ['工作交付物', '暂无记录'],
              ]}
            />,
          )}
        </>
      )
    case '基本信息':
      return (
        <>
          {focus === 'career' && <Career />}
          <Info />
          {pair(
            <Facts
              title="当前岗位"
              icon="user"
              rows={[
                ['岗位', '业务分析师'],
                ['直属上级', '周岚'],
                ['职级', '专业四级'],
              ]}
            />,
            <Facts
              title="教育经历"
              icon="degree"
              rows={[
                ['2018 年', '管理学学士'],
                ['2021 年', '管理学硕士'],
                ['专业方向', '信息管理'],
              ]}
            />,
          )}
        </>
      )
    case '关键历练':
      return (
        <>
          <Career />
          <Box name="岗位变动" icon="work">
            <Table
              columns={['时间', '变动类型', '任职部门', '职级']}
              rows={[
                ['2021.09', '入职', '业务部', '专业三级'],
                ['2024.03', '借调', '运营支持部', '专业三级'],
                ['2024.09', '转岗', '运营支持部', '专业三级'],
                ['2025.06', '晋升', '运营支持部', '专业四级'],
              ]}
            />
          </Box>
        </>
      )
    case '能力素质':
      return (
        <>
          {pair(
            <Facts
              title="专业资格"
              icon="degree"
              rows={[
                ['专业职称', '工程师'],
                ['2023 年登记', '系统集成'],
                ['2025 年登记', '数据分析'],
              ]}
            />,
            <Facts
              title="360° 测评"
              sub="2025 年 · 5 分制"
              rows={[
                ['需求分析', '4.6 分'],
                ['沟通协作', '4.3 分'],
                ['有效评价', '8 份'],
              ]}
            />,
            focus === 'evidence',
          )}
          <Box name="历年测评" icon="trend">
            <Table
              columns={['启动年份', '有效评价', '需求分析', '沟通协作', '文字评价']}
              rows={[
                ['2024', '6 份', '4.4', '4.2', '良好'],
                ['2025', '8 份', '4.6', '4.3', '优秀'],
              ]}
            />
          </Box>
        </>
      )
    case '成就信息':
      return (
        <>
          <Tiles
            items={[
              ['任务参与', '2 项', '按任务去重'],
              ['签报', '4 条', '2026 年'],
              ['研究文稿', '2 篇', '2026 年'],
            ]}
          />
          {pair(
            <Facts
              title="年度考核"
              icon="chart"
              rows={[
                ['2023 年', '良好'],
                ['2024 年', '优秀'],
                ['2025 年', '优秀'],
              ]}
            />,
            <Facts
              title="近三年奖惩"
              icon="medal"
              sub="无惩戒记录"
              rows={[
                ['2024 年', '个人服务保障奖'],
                ['2025 年', '个人服务保障奖'],
                ['2026 年', '团队优秀项目奖'],
              ]}
            />,
          )}{' '}
        </>
      )
    case '工时投入':
    case '工作投入':
      return <TimeAnalysis emp={dim === '工作投入'} compare={focus === 'comparison'} />
  }
}

type ReportProps = { kind: Kind; view: View; board: boolean; focus?: Focus; show: (view: View) => void }
export function Report({ kind, view, board, focus, show }: ReportProps) {
  const overview = view === '概览'
  const full = view === '全部信息'
  const sections = dimensions[kind]
  return (
    <article className="hr-body" data-overview={board} aria-live="polite" key={view + String(board)}>
      {!board && (overview || full) && <Insight label="AI 总述" lines={summary(view, kind)} />}
      {overview ? (
        <div className="hr-overview" data-visual="各维度摘要">
          <h3>
            <I k="sparkle" />
            各维度 AI 摘要
          </h3>
          {sections.map((dim) => (
            <button key={dim} aria-label={'查看' + dim + '详情'} onClick={() => show(dim)}>
              <i>
                <I k={icons[dim]} s={22} />
              </i>
              <b>{dim}</b>
              <span>
                {summary(dim, kind)[0]
                  .split(/(\d{2}:\d{2}|\d+(?:\.\d+)?(?: 人| 次)?)/g)
                  .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
              </span>
              <em>
                查看详情
                <I k="right" s={16} />
              </em>
            </button>
          ))}
        </div>
      ) : (
        (full ? sections : [view]).map((dim) => (
          <section key={dim} className="hr-section" aria-label={dim}>
            {full && (
              <h2 className="hr-chapter">
                <I k={icons[dim]} s={23} />
                {dim}
              </h2>
            )}
            {!board && (
              <Insight label="AI 总结" lines={focus ? [focus.title, focus.detail] : summary(dim, kind)} />
            )}
            <Evidence dim={dim} focus={focus?.visual} />
          </section>
        ))
      )}
    </article>
  )
}
