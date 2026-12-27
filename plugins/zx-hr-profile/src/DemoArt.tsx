import {useId} from 'react'
import type {Topic} from './demo-catalog'

const icons={
  plus:'M12 5v14M5 12h14', arrow:'M4 12h16m-7-7 7 7-7 7', back:'M20 12H4m7-7-7 7 7 7',
  left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', close:'m6 6 12 12M6 18 18 6',
  arrowDown:'m6 9 6 6 6-6', reset:'M3 4v6h6M3.5 9a9 9 0 1 1 .5 7',
  play:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 8.5l5 3.5-5 3.5z',
  exit:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  fold:'M3 4h18v16H3zM9 4v16m7-11-3 3 3 3',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  person:'M16 7.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5 21v-1a7 6 0 0 1 14 0v1',
  org:'M8 3h8v5H8zM2 16h7v5H2zM15 16h7v5h-7zM12 8v4M5.5 16v-4h13v4',
  tag:'M3 4h9l9 9-8 8-10-10ZM8 8h.1',
  calc:'M5 18 18 5M8 7H3m2.5-2.5v5M14 17h7m-7 3h7',
  layers:'m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  spark:'M10 3c.8 6 2 7.2 8 8-6 1-7.2 2.5-8 9-1-6.5-2-8-8-9 6-1 7-2 8-8ZM19 2v5m-2.5-2.5h5M19 16v5m-2.5-2.5h5',
  source:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0',
  check:'M5 12l4 4L19 6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
  edit:'m14 5 5 5M4 20l4-.7L21 6l-4-4L4.5 15.5z',
  doc:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4',
  copy:'M8 8h12v13H8zM4 16H3V3h12v1',
  run:'M6 4v16l14-8z',
  grid:'M3 4h18v16H3ZM3 10h18M10 10v10',
  filter:'M4 6h16M7 12h10m-7 6h4',
}
export function Mark({name,size=17}:{name:keyof typeof icons;size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={icons[name]}/></svg>
}
export function Brand(){
  return <svg className="dm-logo" aria-hidden="true" width="34" height="34" viewBox="0 0 36 36">
    <rect width="36" height="36" rx="10" fill="#345df4"/>
    <path d="m7 23 11-6 11 6-11 6z" fill="#97d5ff"/>
    <path d="m7 18 11-6 11 6-11 6z" fill="#c7e6ff" stroke="#345df4" strokeWidth="1.8"/>
    <path d="m7 13 11-6 11 6-11 6z" fill="white" stroke="#345df4" strokeWidth="1.8"/>
  </svg>
}
export function Method({kind}:{kind:string}){
  const key=kind==='数值计算'?'calc':kind==='条件判定'?'tag':kind==='组合判定'?'layers':'spark'
  return <span className={'da-method da-'+key}><Mark name={key} size={16}/>{kind}</span>
}

// A shared light direction and ground plane keep the five topic illustrations consistent.
export function TopicArt({topic}:{topic:Topic}){
  const id='art'+useId().replace(/[^a-zA-Z0-9]/g,'')
  const [dark,mid,light]={
    education:['#2854f7','#649bff','#bfddff'],
    performance:['#6035de','#9375ff','#dcd4ff'],
    load:['#008b88','#24c0ad','#a4efe5'],
    handover:['#da6710','#ff9d35','#ffdaa1'],
    application:['#1359cd','#42a6ff','#b7e3ff']
  }[topic]
  const front='url(#'+id+'f)', gloss='url(#'+id+'g)'
  return <svg className="da-art" aria-hidden="true" viewBox="0 0 100 88" fill="none">
    <defs>
      <linearGradient id={id+'f'} x2=".8" y2="1"><stop stopColor={mid}/><stop offset="1" stopColor={dark}/></linearGradient>
      <linearGradient id={id+'g'} x2=".7" y2="1"><stop stopColor="white"/><stop offset="1" stopColor={light}/></linearGradient>
    </defs>
    <path d="M13 63 49 45 89 62 55 83Z" fill={mid} opacity=".09"/>
    <ellipse cx="53" cy="71" rx="25" ry="6" fill={mid} opacity=".15"/>
    {topic==='education'?<>
      <path d="M43 60q0-24 24-24 21 0 21 23l-21 8Z" fill={light}/>
      <circle cx="66" cy="26" r="12" fill={light}/><circle cx="62" cy="25" r="12" fill={mid}/>
      <path d="M16 65q1-25 27-25 25 0 26 26l-5 4Z" fill={dark}/>
      <path d="M12 65q0-23 26-23t26 25q0 7-26 7t-26-9Z" fill={front}/>
      <circle cx="42" cy="28" r="15" fill={dark}/><circle cx="38" cy="27" r="15" fill={front}/>
      <path d="M63 50h21v17L74 74l-11-7Z" fill={gloss} stroke="white" strokeWidth="1.4"/>
      <path d="m69 61 4 4 7-8" stroke={dark} strokeWidth="3" strokeLinecap="round"/>
    </>:topic==='performance'?<>
      {[25,40,56].map((h,i)=><g key={h} transform={'translate('+(14+i*21)+' '+(68-h)+')'}>
        <path d={'M0 5h16v'+h+'H0z'} fill={i===2?front:i?mid:light}/>
        <path d={'M16 5 23 1v'+h+'l-7 4z'} fill={dark} opacity={0.4+i*.29}/>
        <path d="M0 5 7 1h16l-7 4z" fill={i?light:gloss}/>
      </g>)}
      <path d="m12 54 19-15 12 6 30-23m-14 0h14v14" stroke="white" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round"/>
    </>:topic==='load'?<>
      <circle cx="54" cy="44" r="30" fill={dark}/><circle cx="48" cy="43" r="30" fill={front}/>
      <circle cx="48" cy="43" r="24" fill={gloss}/><circle cx="48" cy="43" r="19" stroke={mid} strokeDasharray="2 8" strokeWidth="2"/>
      <path d="M48 26v17l12 7" stroke={dark} strokeWidth="4" strokeLinecap="round"/>
      <path d="m60 64 11-20h9l-6 13h10L65 78l5-14Z" fill={front} stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
    </>:topic==='handover'?<>
      <path d="M20 22 64 9l11 6v47L32 74 20 68Z" fill={mid}/><path d="m20 22 12 6 43-13-11-6Z" fill={light}/>
      <path d="m32 28 43-13v47L32 74Z" fill={front}/>
      <path d="m18 35 40-11v47L18 80Z" transform="translate(0 -4)" fill={gloss} stroke="white" strokeWidth="1.4"/>
      <path d="m26 42 23-6m-23 15 17-4m-17 13 11-3" stroke={mid} strokeWidth="3.5" strokeLinecap="round"/>
      <circle cx="66" cy="56" r="17" fill={front} stroke="white" strokeWidth="2"/>
      <path d="m58 56 6 6 10-12" stroke="white" strokeWidth="4" strokeLinecap="round"/>
    </>:<>
      <path d="M48 23v22M23 54v-9h51v9" stroke={mid} strokeWidth="4" strokeLinejoin="round"/>
      {[[48,25],[23,60],[74,60]].map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
        <path d="M-17-8 0 0v18l-17-8Z" fill={mid}/><path d="M17-8 0 0v18l17-8Z" fill={front}/>
        <path d="M-17-8 0-17l17 9L0 1Z" fill={i===0?gloss:light}/>
      </g>)}
    </>}
  </svg>
}
