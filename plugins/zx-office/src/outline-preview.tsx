import React from 'react'
import type {Preview} from './outline-stream.ts'

export function OutlinePreview({plan}:{plan:Preview}){
  const n=plan.titles.length
  const rows=n?plan.titles:plan.topics
  const first=Math.max(0,rows.length-6)
  const caption=plan.reviewing?'正在核对大纲事实':n?'正在拟定大纲':rows.length?'已提取材料中的专题':'正在整理你的要求'
  const count=plan.count?(n?n+' / ':'')+plan.count+' 页':''
  return <div className="page-draft-overlay" data-testid="outline-preview" data-count={n}
      data-review={plan.reviewing} style={{pointerEvents:'none',background:'#fff',zIndex:30}}>
    <svg width="100%" height="100%" viewBox="0 0 1280 720" style={{fontFamily:'Microsoft YaHei, sans-serif'}}>
      <foreignObject x="78" y={rows.length?52:250} width="1124" height="90">
        <div style={{color:'#103766',fontSize:48,lineHeight:'72px',fontWeight:700,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{plan.title}</div>
      </foreignObject>
      <g transform={'translate(0 '+(rows.length?0:200)+')'}>
        <path d="M80 140H1200" stroke="#1762a1" strokeWidth="4"/>
        <text x="80" y="194" fill="#195991" fontSize="27">{caption}</text>
        <text x="1200" y="194" fill="#195991" textAnchor="end" fontSize="27">{count}</text>
      </g>
      {rows.slice(first).map((row,i)=><g key={first+i} transform={'translate(0 '+(i*65+220)+')'}>
        <text x="80" y="38" fontSize="27" fill="#26639c">{n?String(first+i+1).padStart(2,'0'):'•'}</text>
        <foreignObject x="157" y="0" width="1040" height="60">
          <div style={{fontSize:31,lineHeight:'52px',color:'#162e48',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{row}</div>
        </foreignObject>
        <path d="M80 60H1200" stroke="#dde5ef"/>
      </g>)}
      <text x="80" y="676" fill="#536980" fontSize="24">{n?'大纲预览':'输入预览'} · 尚未写入文稿</text>
    </svg>
  </div>
}
