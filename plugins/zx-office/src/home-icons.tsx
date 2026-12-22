import type {Kind} from './home'
const icons = {
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  plus:'M12 4v16M4 12h16',
  resume:'M3 10h12a6 6 0 0 1 0 12H9M3 10l5-5M3 10l5 5',
  home:'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
  star:'M12 3 15 9l6.5 1-4.8 4.7 1.1 6.3L12 18l-5.8 3 1.1-6.3L2.5 10 9 9Z',
  back:'M20 12H4m7-7-7 7 7 7', next:'m9 6 6 6-6 6', send:'M12 20V4m-7 7 7-7 7 7',
  search:'M20.5 20.5 16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  page:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M9 14h6m-3-3v6',
  folder:'M3 18 5 10h17l-2.6 9a2 2 0 0 1-2 1H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2.5 3H19v3',
  clock:'M3 10a9 9 0 1 1 1.2 7M3 5v5h5m4-3v6l3 2',
  sparkle:'M10 4c1.3 5.4 2.4 6.5 8 8-5.6 1.4-6.7 2.6-8 8-1.4-5.4-2.5-6.6-8-8 5.5-1.5 6.6-2.6 8-8ZM19 2v5m-2.5-2.5h5'
}
export function Icon({id,size=18}:{id:keyof typeof icons;size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[id]}/></svg>
}
export function Doc({kind}:{kind:Kind}){
  return <svg className={'zx-doc-icon '+kind} width="28" height="32" viewBox="0 0 28 32" aria-hidden="true">
    <path fill="currentColor" d="M4 1h14l8 8v20q0 2-2 2H4q-2 0-2-2V3q0-2 2-2"/>
    <path fill="#fff" fillOpacity=".48" d="M18 1v6q0 2 2 2h6"/>
    <text x="14" y="24" fill="white" fontFamily="Arial" fontSize="15" fontWeight="700" textAnchor="middle">{kind==='docs'?'W':kind==='sheets'?'X':'P'}</text>
  </svg>
}
