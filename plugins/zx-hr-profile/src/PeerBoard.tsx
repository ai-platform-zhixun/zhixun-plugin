import {useState,type ReactNode} from 'react'
import {InsightLogo} from './InsightLogo'
import {GroupTitle} from './GroupTitle'
import {I} from './Charts'
import {Card} from './ui'
import {Summary} from './OrgInsights'
import {ShareRing,useInsightTopic} from './OrgTopics'
import {comparePeers,deficit,late,loadRate,midRate,pct,peerTopics,signed,weakMiddle,type Peer} from './peer-insights'

type Stats=ReturnType<typeof comparePeers>
type Props={rows:Peer[];title:string;tab:number;report:boolean;ask:()=>void;enter:(path:number[])=>void;navigate:(tab:number)=>void;members:()=>void}
const number=(n?:number|null)=>n==null?'—':n.toLocaleString('zh-CN')
const rate=(n?:number|null)=>n==null?'—':n.toFixed(1)+'%'
const delta=(v:number|null,prev?:number|null)=>v==null||prev==null?'—':signed(Number((v-prev).toFixed(1)))+' 个百分点'
const sum=(rows:Peer[],value:(r:Peer)=>number)=>rows.reduce((n,r)=>n+value(r),0)
const when=(r:Peer)=>r.move_month?Number(r.move_month.slice(-2))+' 月':''
function ring(value:number,total:number,label:string){
  return total>0?<div className="pc-ring"><ShareRing value={value} total={total} label={label}/>{label}</div>:null
}
function meter(value:number|null,max:number,label:string){
  return <span className="pc-meter">{label}{value!=null&&max>0&&<i><b style={{width:Math.min(100,100*value/max)+'%'}}/></i>}</span>
}
function Highlights({a,rows,choose}:{a:Stats;rows:Peer[];choose:(id:number)=>void}){
  const full=a.planned.length===rows.length
  const usage=full&&a.slots>=a.count
  const unit=a.tier
  const moving=rows.filter(r=>r.before_n!=null&&r.move_month)
  const change=moving.length===rows.length&&moving.every(r=>r.move_month===rows[0].move_month)
  return <div className="oi-grid">
    <Summary icon="people" label="人员队伍" caption="在册人数" metric={<>{number(a.count)}<small>人</small></>}
      comparison={<span className="od-quota">{full?'可用编制 '+number(a.slots)+' 人':rows.length+' 个直属'+unit}</span>}
      visual={usage?ring(a.count,a.slots,'编制使用率'):ring(a.largest.count,a.count,a.largest.label+'占比')}
      baseline={<div className="pc-baseline"><span>{change?when(rows[0])+'净变动':'规模最大'}<b>{change?signed(a.count-sum(rows,r=>r.before_n!))+' 人':a.largest.label}</b></span>
        <span>{a.available.length===rows.length?'实际在岗':'编制可比'}<b>{a.available.length===rows.length?number(a.staffed)+' 人':a.planned.length+' / '+rows.length+' '+unit}</b></span></div>}
      go={()=>choose(0)} alert={!!(a.missing.length||a.excess.length||a.ladder.length)}
      note={a.missing.length||a.excess.length?[a.missing.length&&a.missing.length+' 个'+unit+'缺编',a.excess.length&&a.excess.length+' 个'+unit+'超编',a.ladder.length&&a.ladder.length+' 个中级占比偏低'].filter(Boolean).join(' · '):a.read[0].title}/>
    <Summary icon="graph" label="运行情况" caption="11 月工时饱和度" metric={a.rate==null?'—':<>{a.rate.toFixed(1)}<small>%</small></>}
      comparison={<span className="od-quota">可比 {a.loads.length} / {rows.length} {unit}</span>}
      visual={ring(a.high,sum(a.loads,r=>r.covered!),'高负荷占比')}
      baseline={<div className="pc-baseline"><span>当月高负荷<b>{a.loads.length?a.high+' 人':'—'}</b></span><span>连续三个月<b>{a.loads.length?a.persistent+' 人':'—'}</b></span></div>}
      go={()=>choose(3)} alert={!!a.burden} note={a.read[3].title}/>
    <Summary icon="work" label="重点工作" caption="11 月按期验收" metric={a.due?<>{a.met}<small>/ {a.due} 项</small></>:'—'}
      comparison={<span className="od-quota">可比 {a.delivery.length} / {rows.length} {unit}</span>}
      visual={ring(a.met,a.due,'按期率')}
      baseline={<div className="pc-baseline"><span>未按期<b>{a.due?a.due-a.met+' 项':'—'}</b></span><span>12 月待交付<b>{a.delivery.length?sum(a.delivery,r=>r.upcoming!)+' 项':'—'}</b></span></div>}
      go={()=>choose(4)} alert={!!a.delays.length} note={a.delays.length?a.delays.length+' 个'+unit+'未全部按期验收':'已到期工作'+(a.due?'均按期验收':'暂无可比结果')}/>
  </div>
}

function Comparison({a,rows,index,tab,report,enter,navigate}:Props&{a:Stats;index:number}){
  const [expanded,set]=useState(false)
  const f=a.read[index],all=expanded||!!tab||report
  const focus=f.focus
  const priority=(r:Peer)=>r===focus?3:[Number(!!deficit(r))+Number(a.manager.includes(r)),Number(weakMiddle(r)),Number(!!r.unregistered),Number(!!r.sustained),Number(late(r)>0)][index]
  const ordered=[...rows].sort((a,b)=>priority(b)-priority(a))
  const visible=all?ordered:ordered.slice(0,5)
  const grades=rows.some(r=>r.target_mid!=null)
  const plans=rows.some(r=>r.priority||r.outlook)
  const headers=[
    ['在册人数','可用编制','人员变动','管理人数'],
    ['35 岁以下','45 岁及以上',grades?'中级占比':'35 至 44 岁',grades?'中级参考':'在册人数'],
    ['有技能要求','未登记齐全','自评低于参考','低于参考占比'],
    ['11 月饱和度','与上月比','与去年同期比','高负荷 / 持续','频繁出差'],
    plans?['年度方向','下一年方向','11 月按期','12 月待交付']:['11 月按期率','按期 / 到期','未按期验收','12 月待交付']
  ][index]
  function cells(r:Peer):ReactNode[]{
    const diff=deficit(r),v=loadRate(r)
    switch(index){
      case 0:return [meter(r.count,a.largest.count,number(r.count)),<>{number(r.slots)} {diff!==0&&<em>{diff>0?'缺':'超'} {Math.abs(diff)}</em>}</>,
        r.before_n==null?'—':when(r)+' '+signed(r.count-r.before_n),<>{number(r.managers)} {r.manager_plan!=null&&r.managers!=null&&r.manager_plan!==r.managers&&<em>计划 {r.manager_plan}</em>}</>]
      case 1:return [meter(r.young,r.count,pct(r.young,r.count)),meter(r.older,r.count,pct(r.older,r.count)),grades?<em data-alert={weakMiddle(r)}>{rate(midRate(r))}</em>:pct(r.count-r.young-r.older,r.count),grades?rate(r.target_mid):number(r.count)]
      case 2:return [number(r.assessed),number(r.unregistered),number(r.gap),r.assessed&&!r.unregistered?meter(r.gap??null,r.assessed,pct(r.gap!,r.assessed)):'—']
      case 3:return [meter(v,Math.max(120,...a.loads.map(p=>loadRate(p)!)),rate(v)),delta(v,r.last_rate),delta(v,r.prior_rate),r.covered?<>{r.high_n} / <em data-alert={!!r.sustained}>{r.sustained}</em></>:'—',r.frequent==null?'—':r.frequent+' 人']
      default:{
        const acceptance=r.due?r.met+' / '+r.due:'—',next=r.upcoming==null?'—':r.upcoming+' 项'
        return plans?[r.priority||'—',r.outlook||'—',<em data-alert={late(r)>0}>{acceptance}</em>,next]:
          [r.due?meter(r.met!,r.due,pct(r.met!,r.due)):'—',acceptance,r.due?<em data-alert={late(r)>0}>{late(r)} 项</em>:'—',next]
      }
    }
  }
  const range=[a.planned,rows,a.assessed,a.loads,a.delivery][index].length
  return <section data-topic={index} tabIndex={-1} className="pc-chapter">
    <Card className="pc-panel">
      <header><h2><i>0{index+1}</i>{peerTopics[index]}</h2>
        {range<rows.length&&<span>可比 {range} / {rows.length} {a.tier}</span>}
        {!report&&!tab&&index<4&&<button onClick={()=>navigate(index+1)}>维度详情<I k="right" s={17}/></button>}</header>
      <div className="pc-table" data-plans={plans&&index===4} data-load={index===3}>
        <div className="pc-head"><span>直属{a.tier}</span>{headers.map(h=><span key={h}>{h}</span>)}</div>
        {visible.map(r=><button key={r.label} data-focus={focus===r} onClick={()=>enter(r.path)}>
          <strong>{r.label}<I k="right" s={16}/></strong>
          {cells(r).map((cell,j)=><span key={j} data-name={headers[j]}>{cell}</span>)}</button>)}
      </div>
      {rows.length>5&&!tab&&!report&&<button className="pc-more" onClick={()=>set(!expanded)}>{expanded?'收起':'展开全部 '+rows.length+' 个'+a.tier}</button>}
      {tab>0&&<div className="pc-caption">{[
        '编制已扣除冻结名额。人员变动为当月净增减。',grades?'中级占比按专业人员计算，低于部门参考值 5 个百分点以上时提示。':'年龄段按在册人数计算，年龄占比不能替代专业能力评定。',
        '技能自评只作为专业评定的线索，登记不完整时不做比例比较。','持续指连续三个月高负荷，频繁出差指当月出差至少三次。'
      ][index]} 缺少可比记录显示为 —。</div>}
      <div className="pc-finding"><h3><InsightLogo size={24}/>智询洞察</h3><div><strong>{f.title}</strong><p>{f.why}</p><p><b>建议</b>　{f.action}</p>{index===0&&a.manager.length>0&&<p>管理人数与计划不同　{a.manager.map(r=>r.label+signed(r.managers!-r.manager_plan!)+' 人').join('、')}</p>}</div></div>
    </Card>
  </section>
}

export function PeerBoard(props:Props){
  const {rows,title,tab,report,ask,navigate,enter,members}=props
  const {review,choose}=useInsightTopic()
  const a=comparePeers(rows)
  return <section className="oi-board od-board peer-board" data-tier={a.tier} data-report={report} aria-label="直属组织洞察">
    <div className="v2-title oi-title"><GroupTitle title={title+'画像'}/></div>
    {tab?<button className="pc-back" onClick={()=>navigate(0)}>返回智询洞察</button>:<>
      <Highlights {...{a,rows,choose}}/>
      <Card className="od-summary"><header><InsightLogo size={30}/><h2>综合洞察</h2></header>
        <p>{a.overall.why}<strong>建议　{a.overall.action}</strong></p>
        {!report&&<button onClick={ask}>追问智询<I k="right" s={17}/></button>}</Card>
    </>}
    {(!tab||tab===1)&&<Card className="pc-panel pc-directory">
      <header><h2>直属{a.tier}<span>{rows.length}</span></h2><span>在册人数</span>
        {a.available.length===rows.length&&<span>管理岗 {sum(rows,r=>r.managers??0)} 人</span>}
        {!report&&<button onClick={members}>成员 {a.count}</button>}</header>
      <div className="pc-units">{rows.map(r=><button key={r.label} aria-label={'查看'+r.label+'画像'} onClick={()=>enter(r.path)}>
        <strong>{r.label}<I k="right" s={17}/></strong>{meter(r.count,a.largest.count,number(r.count)+' 人')}</button>)}</div>
    </Card>}
    <section className="oi-review" ref={review}><div className="od-stack">
      {peerTopics.map((name,index)=>!tab||index===tab-1?<Comparison key={name} {...props} a={a} index={index}/>:null)}
    </div></section>
  </section>
}
