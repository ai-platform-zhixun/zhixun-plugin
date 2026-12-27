import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import { type Data } from './analysis'
import { rows, story, type Row } from './employeeStory'
import { Block } from './BoardViz'
import { NumbersRow, type Numbers } from './ClassicBoard'
import { review360, axes } from './review360'
import { Face } from './Face'
const months = (n: unknown) => (typeof n === 'number' ? Math.floor(n / 12) + ' 年 ' + (n % 12) + ' 个月' : '—')
export function EmployeeBoard({ x, goto }: { x: Data; goto: (i: number) => void }) {
  const [profile, switchTo] = useState(0)
  const b = x.person!.基本信息 as Row,
    h = x.person!.关键历练 as Row,
    w = x.person!.工作投入 as Row,
    a = x.person!.成就信息
  const info = story(x)
  const review = review360(x)
  const roles = rows(a.任务角色)
  const role = (t: string) => roles.find((v) => v.角色 === t)?.件数 ?? 0
  const latest = info.tests.filter((v) => v.起始 === info.tests[0]?.起始 && v.截至 === info.tests[0]?.截至)
  const title = (name: string, tab: number, icon: string, children: ReactNode) => (
    <Block title={name} icon={icon} right={<button onClick={() => goto(tab)}>详细信息 ›</button>}>
      {children}
    </Block>
  )
  const facts: Numbers = [
    ['工号', b.工号],
    ['年龄', b.周岁, ' 岁'],
    ['所属部门', b.部门],
    ['现任职级', b.职级],
    ['最高学历', b.最高学历],
    ['毕业院校', b.最高学历院校],
    ['加入公司', b.加入公司日期],
    ['公司工龄', months(b.司龄整月)],
    ['现岗时间', months(b.现岗整月)],
    ['现职级时间', months(b.现职级整月)],
  ]
  function line(label: string, values: Numbers) {
    return (
      <div className="bd-detail" key={label}>
        <b>{label}</b>
        {values.length ? <NumbersRow rows={values} /> : <span>暂无登记</span>}
      </div>
    )
  }
  return (
    <div className="bd bd-person" data-screen="employee">
      <div className="bd-profile">
        <div className="bd-title">
          <I k="user" s={18} />
          基本信息
        </div>
        <Face code={b.工号} name={String(b.姓名)} photo={typeof b.照片 === 'string' ? b.照片 : undefined} />
        <strong>{b.姓名}</strong>
        <span>{[b.单位, b.登记岗位].filter(Boolean).join(' · ')}</span>
        <div className="bd-tabs">
          {['个人信息', '教育背景', '任职计划'].map((k, i) => (
            <button key={k} aria-pressed={profile === i} onClick={() => switchTo(i)}>
              {k}
            </button>
          ))}
        </div>
        {profile === 1 ? (
          info.school.length ? (
            info.school.map((s, i) => (
              <div className="bd-school" key={i}>
                <b>{s.学校}</b>
                <p>{[s.学历, s.学位, s.专业].filter(Boolean).join(' · ')}</p>
                {s.起始} — {s.截至}
              </div>
            ))
          ) : (
            <p>暂无教育经历登记</p>
          )
        ) : (
          (profile === 0
            ? facts
            : ([
                ['计划轮岗', b.计划轮岗日],
                ['预计退休', b.预计退休日],
              ] as Numbers)
          ).map(([key, value, unit]) => (
            <div key={key} className="bd-kv">
              <span>{key}</span>
              <b>
                {value ?? '—'}
                {value != null && unit}
              </b>
            </div>
          ))
        )}
      </div>
      {title(
        '成就信息',
        4,
        'medal',
        <>
          {info.grade && <div className="bd-note">{info.grade}</div>}
          {line('工作成果', [
            ['经办任务', role('经办人'), '项'],
            ['协调任务', role('协调人'), '项'],
            ['关联签报', a.关联签报份数 as number, '份'],
            ['研究文稿', a.关联研究文稿份数 as number, '份'],
          ])}
          {line(
            '绩效考核',
            info.annual.slice(-4).map(([y, g]) => [y + ' 年', g.join('、')]),
          )}
          {line('奖惩情况', [
            ['有效奖励', info.awards.length, '项'],
            ['近三年奖励', info.awards.filter((v) => String(v.日期) > '2023-12-19').length, '项'],
            ['有效惩戒', info.penalties.length, '项'],
            ['近三年惩戒', info.penalties.filter((v) => String(v.日期) > '2023-12-19').length, '项'],
          ])}
        </>,
      )}
      {title(
        '能力素质',
        3,
        'layers',
        <>
          <div className="bd-note">
            {review? '360评价 · '+review.count+' 人 · 综合 '+review.overall+' 分' : latest.length ? String(latest[0].起始) + ' 起 · 360 测评分项均分' : '暂无 360 测评分项'}　专业资格{' '}
            {info.certs.length} 项
          </div>
          {review?line('综合评分',axes.map((k,i)=>[k,review.scores[i]])):latest.length ? (
            ['工作业绩', '工作态度', '工作作风', '工作能力'].map((k) =>
              line(
                k,
                latest
                  .filter((t) => t.分项 === k)
                  .slice(0, 5)
                  .map((t) => [String(t.指标), t.均分]),
              ),
            )
          ) : info.certs.length ? (
            info.certs.slice(0, 4).map((c, i) => (
              <div className="bd-kv" key={i}>
                <span>{c.资格名称}</span>
                <b>
                  {c.资格等级}　{c.颁发日期}
                </b>
              </div>
            ))
          ) : (
            <div className="bd-empty">尚无有效测评或资格记录</div>
          )}
          {!review && !latest.length && (
            <div className="bd-practice">
              <b>相关任职经历</b>
              {info.roles.slice(0, 3).map((r, i) => (
                <span key={i}>
                  {r.岗位}{' '}
                  <small>
                    {r.开始} — {r.计至}
                  </small>
                </span>
              ))}
              {info.rep && <span>登记任务　{info.rep.任务名称}</span>}
            </div>
          )}
        </>,
      )}
      <div className="bd-row" style={{ gridTemplateColumns: '1.2fr 1fr' }}>
        {title(
          '关键历练',
          2,
          'work',
          <>
            <NumbersRow
              rows={[
                ['晋升', h.晋升事件数, '次'],
                ['任职部门', info.departments.length, '个'],
                ['轮岗', h.轮岗事件数, '次'],
                ['外派履历', h.外派履历条数, '条'],
              ]}
            />
            <div className="bd-track">
              {info.roles
                .slice(0, 4)
                .reverse()
                .map((r, i) => (
                  <span key={i} title={String(r.岗位)}>
                    <b>{r.部门 ?? r.岗位}</b>
                    {String(r.开始 ?? '—').slice(0, 7)}
                  </span>
                ))}
            </div>
          </>,
        )}
        {title(
          '工作投入',
          5,
          'clock',
          <NumbersRow
            large
            rows={[
              ['平均下班', w.平均下班时间],
              ['年内出差', w.年内已完成出差次数, '次'],
              ['年内休假', w.休假天数, '天'],
            ]}
          />,
        )}
      </div>
    </div>
  )
}
