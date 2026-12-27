import type {Topic,Meaning} from './demo-catalog'

export function MeaningBadge({kind}:{kind:Meaning|null}){
  return kind?<span className="da-meaning" data-tone={kind}>{kind}</span>:null
}
const icons={
  team:'M15 20v-1a6 5 0 0 0-12 0v1M12.5 7.5a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0ZM16 4.5a3.5 3.5 0 0 1 0 6.6M17 14a5 5 0 0 1 4 5v1',
  chart:'M3 20h18M5 16v-4m6 4v-6m6 6V9M4 8l5-4 4 2 6-4m-4 0h4v4',
  handover:'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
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


const topicIcons={education:'team',performance:'chart',load:'clock',handover:'handover',application:'org'} as const
export function TopicArt({topic}:{topic:Topic}){
  return <i className="da-art" data-topic={topic}><Mark name={topicIcons[topic]} size={19}/></i>
}
