import { InsightLogo } from './InsightLogo'
import { useEffect, useState } from 'react'
import { request } from './Scope'
import { I } from './Charts'
import { Illustration } from './Illustration'
import { Button, Card } from './ui'

export type LocalMember = {
  id:string; name:string; unit:string; department:string; job:string; skills:string; fresh:boolean|null
  grade?:string;position?:string;specialty?:string;initiative?:string|null
  rotated?:boolean;currentSkills?:string;jobSkills?:string
  defaultPortrait?:'male'|'female'
  record?:{number:string;grade:string|null;review:boolean;photo:boolean;education:number|null;history:number|null}
}
export type BookRecord = {
  number:string;grade:string|null;review:boolean;picture:string|null;basic:string
  education:string;history:string;performance:string
}
type Child = {label:string;count:number;path:number[];groups?:number;photos?:number;review?:number;education?:number;grades?:number;work?:number}
export type BookOverview = {
  level:string;groups:number;photos:number;education:number;work:number
  review:number;grades:number;children:Child[]
}
const size=12
const list=(v:string)=>v.split(/\r?\n/).filter(x=>x.trim()&&x.trim()!=='—')
const count=(v:number|null|undefined,label:string)=>v==null?'':v+' '+label

export function DefaultPortrait({kind}:{kind:LocalMember['defaultPortrait']}){
  if(kind!=='male'&&kind!=='female')return null
  return <span className="rb-photo rb-default" role="img" aria-label={kind==='female'?'默认女性头像':'默认男性头像'}>
    <Illustration index={kind==='female'?1:0}/>
  </span>
}

/** Load only the visible page. Do not retain picture URLs in the shared snapshot pool. */
export function LocalRows({rows,inspect,revision}:{rows:LocalMember[];inspect:(id:string)=>void;revision:string}){
  const [page,go]=useState(0)
  const [attempt,retry]=useState(0)
  const [result,show]=useState<{key:string;photos?:Record<string,string>}>()
  const start=page*size
  const visible=rows.slice(start,start+size)
  const ids=visible.filter(m=>m.record?.photo).map(m=>m.id).join(',')
  useEffect(()=>{
    if(!ids){show(undefined);return}
    const abort=new AbortController()
    show(undefined)
    request({op:'rosterPhotos',ids:ids.split(',')},abort.signal).then(value=>{
      if(abort.signal.aborted)return
      if(value.revision!==revision||ids.split(',').some(id=>!/^data:image\/(?:jpeg|png);base64,/.test(value.photos?.[id]??'')))
        throw Error('Unexpected roster revision')
      show({key:ids,photos:value.photos})
    }).catch(()=>{if(!abort.signal.aborted)show({key:ids})})
    return ()=>abort.abort()
  },[ids,revision,attempt])
  const images=result?.key===ids?result.photos:undefined
  const mixed=rows.some(m=>!m.record)
  return <section className="v2-evidence rb-list">
    <div className="v2-tablehead"><h3>在册人员</h3>
      {result?.key===ids&&!images&&<button onClick={()=>retry(x=>x+1)}>照片读取失败，重试</button>}
    </div>
    {rows.length?<div className="v2-scroll"><table aria-label="在册人员">
      <thead><tr><th>姓名</th><th>单位</th><th>部门</th><th>职级</th>
        <th>教育经历</th><th>工作经历</th>{mixed&&<><th>岗位</th><th>登记技能</th></>}</tr></thead>
      <tbody>{visible.map(m=>{
        const r=m.record
        return <tr key={m.id}>
          <td><div className="rb-identity">
            {r?<span className="rb-photo" aria-hidden="true">{images?.[m.id]&&<img alt="" src={images[m.id]}/>}</span>:
              <DefaultPortrait kind={m.defaultPortrait}/>}
            <div><button type="button" onClick={()=>inspect(m.id)}>{m.name}<I k="right" s={14}/></button>
            {r&&<small>{r.number}{r.review&&<em>同名待核</em>}</small>}</div>
          </div></td>
          <td>{m.unit}</td><td>{m.department}</td><td>{r?.grade??m.grade}</td>
          <td>{count(r?.education,'段')}</td><td>{count(r?.history,'段')}</td>
          {mixed&&<><td>{[m.position==='成员'?'':m.position,m.job].filter(Boolean).join(' · ')}</td><td>{m.jobSkills??m.skills}</td></>}
        </tr>
      })}</tbody>
    </table></div>:<p className="v2-empty">暂无在册人员</p>}
    {rows.length>size&&<footer><span>{start+1} – {Math.min(start+size,rows.length)} / {rows.length}</span>
      <button disabled={!page} onClick={()=>go(page-1)}>上一页</button>
      <button disabled={start+size>=rows.length} onClick={()=>go(page+1)}>下一页</button></footer>}
  </section>
}

function History({title,items}:{title:string;items:string[]}){
  return <Card className="rb-history"><h2>{title}</h2>
    {items.length?<ol>{items.map((line,i)=>{
      const match=line.match(/^((?:\d{4}-\d{2}|—) (?:至 \d{4}-\d{2}|至今))\s+(.*)$/)
      return <li key={i}>{match&&<time>{match[1]}</time>}<div>{match?.[2]??line}</div></li>
    })}</ol>:<div className="rb-absent"></div>}
  </Card>
}

export function BookPerson({name,subtitle,record:r}:{name:string;subtitle:string;record:BookRecord}){
  return <section className="v2-body rb-person" aria-label="员工档案">
    <Card className="rb-summary">
      {r.picture&&<img className="rb-portrait" alt="员工照片" src={r.picture}/>}
      <div className="rb-profile"><small>{subtitle}</small>
        <div className="v2-title"><h1>{name}</h1>{r.grade&&<strong>{r.grade}</strong>}
          {r.review&&<em>同名待核</em>}</div>
        <div className="rb-facts" aria-label="基本信息">{list(r.basic).map((x,i)=><span key={i}>{x}</span>)}</div>
      </div>
      <div className="rb-id"><small>档案编号</small><b>{r.number}</b></div>
    </Card>
    <div className="rb-history-grid">
      <div><History title="教育经历" items={list(r.education)}/>
        <Card className="rb-performance"><h2>年度绩效</h2><dl>{list(r.performance).map((item,i)=>{
          const [year,...rest]=item.trim().split(/\s+/)
          const value=rest.join(' ')
          return <div key={i}><dt>{year}</dt><dd>{value==='—'?'':value}</dd></div>
        })}</dl></Card>
      </div>
      <History title="工作经历" items={list(r.history)}/>
    </div>
  </section>
}

export function BookBoard({title,count:n,summary:s,more,enter,to}:{
  title:string;count:number;summary:BookOverview;more:()=>void;enter:(p:number[])=>void;to:(i:number)=>void
}){
  const root=s.level==='集团'
  const ranked=s.children.filter(c=>c.count>0&&c.groups&&c.groups>0)
    .map(c=>({...c,average:c.count/c.groups!})).sort((a,b)=>b.average-a.average)
  const largest=ranked[0]
  const mean=s.groups>0?n/s.groups:0
  const compare=root&&ranked.length>1&&ranked.length===s.children.length&&mean>0&&
    ranked.reduce((sum,c)=>sum+c.count,0)===n&&ranked.reduce((sum,c)=>sum+c.groups!,0)===s.groups&&
    largest.average>mean

  const items=root?[
    ['在册人数',n,'人'],['直属单位',s.children.length,'个'],['部门总数',s.groups,'个']
  ]:[
    ['在册人数',n,'人'],['已登记教育经历',s.education,'人'],['已登记工作经历',s.work,'人']
  ]
  return <section className="v2-body rb-board" aria-label="组织概览">
    <div className="v2-title"><h1>{title}{root?'画像':''}</h1>
      <Button aria-label={'成员 '+n} onClick={more}><I k="people" s={18}/>成员名册</Button>
    </div>
    <div className="rb-measures">{items.map(([label,v,unit])=><Card key={label}>
      <h3>{label}</h3><strong>{v.toLocaleString('zh-CN')}<small> {unit}</small></strong>
    </Card>)}</div>
    {compare&&<Card className="rb-insight">
      <strong><InsightLogo size={28}/>智询洞察</strong>
      <div>{largest.label}每个部门平均 {largest.average.toFixed(1)} 人，高于集团的 {mean.toFixed(1)} 人。团队规模较大，直接比较高负荷人数会放大规模差异。
        <p>建议比较同类部门持续高负荷人员的占比，优先支持压力集中且有岗位空缺的部门。</p></div>
    </Card>}
    {s.children.length>0?<Card className="rb-children">
      <div className="v2-tablehead"><h2>{root?'直属单位':'下设部门'}</h2><button onClick={()=>to(1)}>组织结构<I k="right" s={16}/></button></div>
      <div className="rb-rows" data-group={root}>
        <div className="rb-col">{(root?['单位','部门数','在册人数','集团占比']:['部门','在册人数','登记职级','教育经历','工作经历','本部占比']).map(c=><span key={c}>{c}</span>)}</div>
        {s.children.map(c=><button key={c.path.join('.')} className="rb-child" onClick={()=>enter(c.path)}>
          <strong>{c.label}</strong>
          {root&&<span>{c.groups}</span>}<b>{c.count} 人</b>
          {!root&&<><span>{c.grades} 人</span><span>{c.education} 人</span><span>{c.work} 人</span></>}
          <span className="rb-share"><i><i style={{width:(100*c.count/n)+'%'}}/></i>{(100*c.count/n).toFixed(1)}%</span>
          <I k="right" s={16}/>
        </button>)}
      </div>
    </Card>:<Card className="rb-dept"><h2>人员配置</h2>
      <button onClick={()=>to(2)}>查看职级分布与在册人员<I k="right" s={16}/></button></Card>}
  </section>
}
