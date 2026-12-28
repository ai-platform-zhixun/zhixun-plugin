import { useId } from 'react'
import type { Data } from './analysis'
import type { Reading } from './executive-reading'
import { decisionCards } from './decision-cards'
import { I } from './Charts'
import { Card } from './ui'

function Sparkline({ series }: { series: number[] }) {
  const id = useId()
  const low = Math.min(...series)
  const span = Math.max(...series) - low
  const points = series.map((n,i)=>[5+i*130/(series.length-1), span ? 42-(n-low)*34/span : 24])
  const path = 'M'+points.map(p=>p.join(' ')).join('L')
  return <svg viewBox="0 0 140 52" className="dc-spark" role="img" aria-label={'按月排列 '+series.join('、')}>
    <defs><linearGradient id={id} x2="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".25"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
    </linearGradient></defs>
    <path d={path+'V52H5Z'} fill={'url(#'+id+')'}/>
    <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    {points.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r={i===points.length-1?3.6:2.4} fill="var(--surface)" stroke="currentColor" strokeWidth="2"/>)}
  </svg>
}

interface Props {
  x: Data
  reading: Reading
  example?: string
  open: (title:string, lines:string[], tab:number, projects:boolean)=>void
}

export function DecisionCards({x,reading,example,open}:Props) {
  const cards = decisionCards(x,reading,example)
  return <div className="dc-grid" aria-label={x.person?'员工要点':'组织要点'}>
    {cards.map(({title,label,value,unit,change,progress,detail,series,scores,warning,basis,tab,projects},i)=>
      <Card key={title} className="dc-item">
        <button type="button" className="dc-open" aria-label={'查看'+title+'依据'}
          onClick={()=>open(title,basis,tab,!!projects)}>
          <span className="dc-heading"><I k={i===0 ? x.person?'medal':'people' : i===1?'work':'graph'} s={23}/>
            {title}<I k="right" s={18}/></span>
          <span className="dc-metric">
            <span className="dc-stat">
              <span>{label}</span>
              <strong data-word={/[^\d,.]/.test(value)}>{value}{unit && <small>{unit}</small>}</strong>
            </span>
            {series && series.length>1 && <Sparkline series={series}/>}
            {scores && <span className="dc-scores" aria-hidden="true">
              {scores.map((n,i)=><i key={i} style={{height:n+'%'}} data-peak={n===Math.max(...scores)}/>)}
            </span>}
            {progress && progress.total>0 && <span className="dc-progress" aria-label={'完成率 '+Math.round(100*progress.done/progress.total)+'%'}>
              <span><i style={{width:progress.done/progress.total*100+'%'}}/></span>
              {Math.round(100*progress.done/progress.total)}%
            </span>}
          </span>
          {change && <span className="dc-change">{change}</span>}
          <span className="dc-footer" data-warning={warning}>
            {progress?.late ? <b>{progress.late} 项延期</b> : null}
            {detail}
          </span>
        </button>
      </Card>)}
  </div>
}
