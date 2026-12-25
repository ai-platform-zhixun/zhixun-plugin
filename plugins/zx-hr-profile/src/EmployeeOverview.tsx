import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import { Timeline } from './PortraitViews'
import { story, rows, join, type Row } from './employeeStory'
import type { Data } from './analysis'
import type { Key } from './studio'

function Block({
  title,
  icon,
  action,
  children,
  wide = false,
}: {
  title: string
  icon: string
  action?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  return (
    <article className={wide ? 'es-wide' : ''}>
      <div className="es-head">
        <strong>
          <I k={icon} s={19} />
          {title}
        </strong>
        {action}
      </div>
      {children}
    </article>
  )
}
function Tabs({ items, value, choose }: { items: string[]; value: string; choose: (v: string) => void }) {
  return (
    <div className="es-tabs">
      {items.map((k) => (
        <button type="button" key={k} aria-pressed={k === value} onClick={() => choose(k)}>
          {k}
        </button>
      ))}
    </div>
  )
}
function List({
  items,
  limit = 4,
  empty = '暂无登记记录',
}: {
  items: ReactNode[]
  limit?: number
  empty?: string
}) {
  const [open, set] = useState(false)
  return items.length ? (
    <>
      <div className="es-list">
        {items.slice(0, open ? items.length : limit).map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>
      {items.length > limit && (
        <button className="es-more" aria-expanded={open} onClick={() => set(!open)}>
          {open ? '收起' : '查看全部 ' + items.length + ' 条'} <I k={open ? 'up' : 'arrow'} s={15} />
        </button>
      )}
    </>
  ) : (
    <div className="es-empty">{empty}</div>
  )
}
function line(label: unknown, text: unknown, tail?: unknown) {
  return (
    <>
      <span>{String(label || '—')}</span>
      <b>{String(text || '—')}</b>
      {tail != null && <span>{String(tail)}</span>}
    </>
  )
}
function role(r: Row) {
  return line(
    join(r.开始 || '起始未登记', r.计至),
    join(r.部门 && !String(r.岗位).startsWith(String(r.部门)) ? r.部门 : '', r.岗位 || r.单位),
    join(r.任职类型 !== '主要任职' ? r.任职类型 : '', r.变动),
  )
}
export function EmployeeOverview({
  x,
  goto,
  generate,
  busy,
  supplements,
}: {
  supplements?: ReactNode[]
  x: Data
  goto: (n: number) => void
  generate: (q: string, keys: Key[]) => void
  busy: boolean
}) {
  const s = story(x),
    p = x.person!,
    a = p.成就信息,
    w = p.工作投入,
    t = p.所在团队
  const [proof, open] = useState(''),
    [stage, setStage] = useState('主职'),
    [team, setTeam] = useState('职级'),
    [more, show] = useState(false),
    [award, choose] = useState('奖励与表彰')
  const [period, select] = useState(''),
    [item, setItem] = useState('')
  const detail = (n: number, label: string) => (
    <button className="es-link" onClick={() => goto(n)}>
      {label}
      <I k="right" s={15} />
    </button>
  )
  const ai = (label: string, keys: Key[]) => (
    <button
      className="px-gen"
      disabled={busy}
      onClick={() => generate(label === 'AI 生成画像' ? '生成员工画像' : label, keys)}
    >
      <I k="spark" s={16} />
      {label}
    </button>
  )
  const roles = s.roles.map(role)
  const changes = s.changes.map((r) => line(r.生效日, [r.原岗位 || '—', r.新岗位 || '—'].join(' → '), r.原因))
  const history: Record<string, ReactNode[]> = {
    主职: roles,
    其他经历: s.other.map(role),
    异动: changes,
    教育: s.school.map((r) => line(join(r.起始, r.截至), join(r.学校, r.专业), r.学历)),
  }
  const tasks = s.tasks.map((r) => line(r.完成日 || r.分配日, r.任务名称, join(r.角色, r.状态)))
  const most = s.rep
  const topics = [
    {
      label: '任职经历',
      text:
        s.departments.length > 1
          ? s.departments.slice(0, 3).reverse().join(' → ')
          : join(s.roles[0]?.岗位, s.roles[0]?.变动) || '主职记录待补充',
      items: roles,
    },
    {
      label: !most && s.certs.length ? '专业资格' : '代表事项',
      text: most
        ? join(most.角色, most.任务名称)
        : s.certs.length
          ? join(s.certs[0].资格名称, s.certs[0].资格等级)
          : '暂无任务登记',
      items: most ? tasks : s.certs.map((r) => line(r.颁发日期, r.资格名称, r.资格等级)),
    },
    { label: '面谈切入点', text: s.prompt, items: most ? [tasks[s.tasks.indexOf(most)]] : changes },
  ]
  const evidence = topics.find((v) => v.label === proof)
  const grades = more ? s.annual : s.annual.slice(-6)
  const docs = rows(a.年度材料)
  const max = Math.max(1, ...docs.map((r) => Number(r.签报) + Number(r.研究文稿)))
  const decisions =
    award === '奖励与表彰'
      ? s.awards
      : award === '处分'
        ? s.penalties
        : s.events.filter((r) => !s.penalties.includes(r) && !s.awards.includes(r))
  const date = (r: Row) => join(r.起始, r.截至) || '日期未登记'
  const periods = [...new Set(s.tests.map(date))]
  const tested = s.tests.filter((r) => date(r) === (period || periods[0]))
  const areas = [...new Set(tested.map((r) => String(r.分项 || '其他')))]
  const same = rows(a.同名事项)
  return (
    <div className="es-wrap">
      <div className="es-layout">
        <Block
          wide
          title="人才洞察"
          icon="spark"
          action={ai('AI 生成画像', ['service', 'experience', 'cert', 'results', 'grades'])}
        >
          <div className="es-summary">{s.summary}</div>
          <div className="es-topics">
            {topics.map((v) => (
              <button
                key={v.label}
                aria-expanded={proof === v.label}
                disabled={!v.items.length}
                onClick={() => open(proof === v.label ? '' : v.label)}
              >
                <strong>
                  {v.label}
                  {!!v.items.length && <I k={proof === v.label ? 'up' : 'arrow'} s={16} />}
                </strong>
                {v.text}
              </button>
            ))}
          </div>
          {evidence && (
            <div className="es-proof">
              <strong>{evidence.label}依据</strong>
              <List key={proof} items={evidence.items} />
            </div>
          )}
        </Block>
        {supplements?.[0]}
        <Block title="成长轨迹" icon="trend" action={ai('AI 轨迹洞察', ['history', 'changes', 'service'])}>
          <Tabs items={Object.keys(history)} value={stage} choose={setStage} />
          <div className="es-timeline">
            <List items={history[stage]} key={stage} limit={4} />
          </div>
        </Block>
        <Block title="历年考核" icon="calendar" action={detail(4, '成就明细')}>
          {grades.length ? (
            <>
              <div className="es-grades">
                {grades.map(([year, g]) => (
                  <div key={year}>
                    <span>{year}</span>
                    <b>{g.join(' / ')}</b>
                  </div>
                ))}
              </div>
              {s.annual.length > 6 && (
                <button className="es-more" onClick={() => show(!more)}>
                  {more ? '最近六年' : '全部 ' + s.annual.length + ' 年'} <I k={more ? 'up' : 'arrow'} s={15} />
                </button>
              )}
            </>
          ) : (
            <div className="es-empty">暂无年度考核登记</div>
          )}
        </Block>
        {supplements?.[1]}
        {supplements?.[2]}
        <Block wide title="代表性工作" icon="stack" action={ai('AI 面谈建议', ['results', 'experience', 'cert'])}>
          <List items={tasks} empty="暂无任务登记" />
          {docs.length > 0 && (
            <div className="es-material">
              <div>
                <strong>历年关联材料</strong>
                <span>签报</span>
                <span>研究文稿</span>
              </div>
              <List
                limit={3}
                items={docs
                  .map((r) => line(r.年度, join(r.签报 + ' 份签报', r.研究文稿 + ' 份研究文稿'), null))
                  .map((v, i) => (
                    <>
                      {v}
                      <div className="es-track">
                        <i style={{ width: (Number(docs[i].签报) * 100) / max + '%' }} />
                        <i style={{ width: (Number(docs[i].研究文稿) * 100) / max + '%' }} />
                      </div>
                    </>
                  ))}
              />
            </div>
          )}
        </Block>
        <Block title="奖励与处分" icon="medal">
          <Tabs items={['奖励与表彰', '处分', '撤销或待核']} value={award} choose={choose} />
          <List
            key={award}
            items={decisions.map((r) =>
              line(r.日期, r.名称 || r.类型, r.撤销 === 'Y' ? '已撤销' : join(r.等级, r.类型)),
            )}
            empty={'暂无' + award + '记录'}
          />
        </Block>
        <Block title="专业资格与技能" icon="degree" action={detail(3, '能力明细')}>
          <List
            items={[
              ...s.certs.map((r) => line(r.颁发日期 || '资格', r.资格名称, r.资格等级)),
              ...rows(p.能力素质.模拟自述技能).map((r) => line('本人自述', r.技能, r.自述程度)),
            ]}
          />
        </Block>
        {!!s.tests.length && (
          <Block
            wide
            title="360° 测评"
            icon="graph"
            action={
              <select
                aria-label="测评周期"
                value={period || periods[0]}
                onChange={(e) => {
                  select(e.target.value)
                  setItem('')
                }}
              >
                {periods.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            }
          >
            <Tabs items={areas} value={item || areas[0]} choose={setItem} />
            <List
              key={period + item}
              items={tested
                .filter((r) => String(r.分项 || '其他') === (item || areas[0]))
                .map((r) => line(r.条数 + ' 条评分', r.指标, '均分 ' + r.均分))}
            />
          </Block>
        )}
        {supplements?.[3]}
        {supplements?.[4]}
        <Block title="工作节奏" icon="clock" action={detail(5, '投入明细')}>
          <div className="es-metrics">
            {join(
              w.完整周合计小时 != null ? '完整周 ' + w.完整周合计小时 + ' 小时' : '',
              w.平均下班时间 ? '平均下班 ' + w.平均下班时间 : '',
              w.年内已完成出差次数 != null ? '出差 ' + w.年内已完成出差次数 + ' 次' : '',
            )}
          </div>
          <Timeline x={x} />
        </Block>
        {t && (
          <Block
            title="所在团队"
            icon="people"
            action={
              <span>
                {String(t.在册)} 人在册 · {String(t.在岗)} 人在岗
              </span>
            }
          >
            <Tabs items={['职级', '司龄', '年龄']} value={team} choose={setTeam} />
            <List
              key={team}
              items={rows(t[team]).map((r) => (
                <>
                  <span>{String(r.名称 || '未登记')}</span>
                  <div className="es-track">
                    <i style={{ width: (100 * Number(r.人数)) / Math.max(1, Number(t.在册)) + '%' }} />
                  </div>
                  <b>{r.人数} 人</b>
                </>
              ))}
            />
          </Block>
        )}
        {!!same.length && (
          <Block wide title="同名事项涉及部门" icon="link" action={<span>任务同名不代表共同参与</span>}>
            <List items={same.map((r) => line(r.单位, r.事项, r.部门))} />
          </Block>
        )}
        {supplements?.slice(5)}
      </div>
    </div>
  )
}
