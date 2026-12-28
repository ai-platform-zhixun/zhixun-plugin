import { Card } from './ui'
import { I } from './Charts'
import { type Child, num, point, rate, ranked } from './org-reading'

const headers=[
  ['月末在岗','岗位缺编','岗位超编','45 岁及以上','独立履职'],
  ['投入率','与上月比','与去年同期比','高负荷 / 持续','出差 / 频繁'],
  ['按期 / 到期','未按期','下月交付','一周内到期','排期重叠'],
  ['上月在岗','入职','离职','净调入','本月在岗'],
  ['35 岁以下','35 至 44 岁','45 岁及以上','男 / 女','党员占比'],
]
const asCount=(n:number|null)=>n==null?'—':num(n)+' 人'
const pending=(n:number)=>n>0?n+' 人':'—'
function fields(row:Child,mode:number){
  const a=row.facts
  if(mode===1)return [rate(row.rate),point(row.delta),point(row.yoy),a.high+' / '+a.sustained+' 人',a.travel+' 次 / '+a.frequent+' 人']
  if(mode===2)return [row.due?row.met+' / '+row.due+' 项':'—',row.due-row.met+' 项',row.upcoming+' 项',a.near+' 项',a.conflicts+' 项']
  if(mode===3)return [asCount(row.count-row.change),asCount(row.hires),asCount(row.exits),
    row.hires==null?'—':(row.transfers>0?'+':'')+row.transfers+' 人',asCount(row.count)]
  if(mode===4)return [...a.ages.map(asCount),a.men+' / '+a.women+' 人',
    a.party==null?'—':(a.party*100/row.count).toFixed(1)+'%']
  return [asCount(row.count),pending(a.short),pending(a.over),asCount(a.ages[2]),asCount(a.verified)]
}
function warn(r:Child,mode:number,col:number){
  if(mode===0)return (col===1&&r.facts.short>0)||(col===2&&r.facts.over>0)
  if(mode===1)return (col===3&&r.facts.sustained>0)||(col===4&&r.facts.frequent>0)
  return mode===2&&((col===1&&r.due>r.met)||(col===4&&r.facts.conflicts>0))
}

export function OrgComparison({rows,enter,tier,mode,select}:{
  rows:Child[];enter:(path:number[])=>void;tier:string;mode:number;select:(i:number)=>void
}){
  const order=mode===1?ranked(rows,c=>c.facts.sustained*10000+c.facts.high):
    mode===2?ranked(rows,c=>c.facts.conflicts*10000+c.due-c.met):rows
  return <section tabIndex={-1} data-topic="3" className="od-group">
    <Card className="oi-list">
      <header><h2>{tier==='单位'?'直属单位':'所属部门'}对比</h2>
        <div className="od-switch" role="group" aria-label="对比指标">
          {['编制','运行','交付','流动','构成'].map((label,i)=><button key={label}
            aria-pressed={mode===i} onClick={()=>select(i)}>{label}</button>)}
        </div>
      </header>
      <div className="oi-rows" data-view={mode}>
        <div className="oi-columns"><span>{tier}</span>{headers[mode].map(x=><span key={x}>{x}</span>)}</div>
        {order.map(c=><button type="button" className="oi-child" key={c.path.join('.')} onClick={()=>enter(c.path)}>
          <strong>{c.label}</strong>
          {fields(c,mode).map((value,i)=><span key={i} data-field={headers[mode][i]} data-warn={warn(c,mode,i)}>{value}</span>)}
          <I k="right" s={18}/>
        </button>)}
      </div>
      {mode===1&&<p className="oi-context">持续高负荷按连续三个月计算，频繁出差按本月出差至少 3 次统计。</p>}
      {mode===4&&<p className="oi-context">仅展示部门汇总。人数过少或缺少统计时显示为 —。</p>}
      {mode===3&&rows.some(r=>r.hires==null)&&<p className="oi-context">暂无入离职月报</p>}
    </Card>
  </section>
}
