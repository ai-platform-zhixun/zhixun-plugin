import { useId } from 'react'
import { Illustration } from './Illustration'

function Skyline({ paint }: {paint:(key:string)=>string}) {
  return <>
    <g opacity=".34" fill="#dff7ff">
      {[[43,82,13],[62,65,21],[80,93,26],[158,71,26],[175,47,19],[201,80,14],[216,74,18]].map(([x,y,w])=>
        <path key={x} d={`M${x} ${y}l${w} -5V143H${x}Z`}/>)}
    </g>
    <g stroke="#cfedff" opacity=".45" fill="none">
      <path d="m15 138 129-57 89 39M9 153l142-64 96 45M35 153l114-51 101 44M51 122l89 42M27 133l70 32M176 164l61-26"/>
      <path d="M27 90C57 60 151 26 191 40" strokeDasharray="3 4"/>
    </g>
    <path fill="#1366e3" d="m44 126 97-43 83 37v8l-96 44-84-37Z"/>
    <path fill={paint('glass')} stroke="#cbf4ff" d="m44 126 97-43 83 37-96 44Z"/>
    {[[170,121,53,22],[130,139,105,30],[82,132,47,20],[184,142,39,18]].map(([x,y,h,w],i)=>
      <g key={x} transform={`translate(${x},${y})`}>
        <path d={`M0 0l-${w} -9v-${h}l${w} 9Z`} fill={paint('sky')}/>
        <path d={`M0 0l${w} -9v-${h}l-${w} 9Z`} fill={paint('sea')}/>
        <path transform={`translate(0 -${h})`} d={`M0 0l-${w} -9 ${w} -9 ${w} 9Z`} fill="#f4fdff"/>
        {i===1 && <path d="m-20-114 20-6 20 6-20 6Z" fill="#b4e0ff"/>}
        {Array.from({length:Math.floor(h/6)-1},(_,j)=>
          <path key={j} d={`M-${w-2} -${j*6+16}l${w-4} 8m4 0 ${w-4} -8`} stroke="#e1faff"
            strokeWidth={j%4===0?1.6:1} opacity={j%4===0?.9:.5}/>)}
        {i===1 && <path stroke="white" opacity=".65" strokeWidth="1.6" d="M-27-9v-104M-19-6v-105M-10-4v-104M0 0v-105M10-3v-105M20-6v-105"/>}
      </g>)}
    <path d="M5 126C87 161 222 107 241 60" fill="none" stroke="#afffff" strokeWidth="1.5"/>
    <path d="M11 129C88 170 208 118 246 71" fill="none" stroke="#fff" opacity=".48"/>
    <circle cx="65" cy="137" r="3" fill="white"/><circle cx="192" cy="42" r="3" fill="#c1ffff"/>
  </>
}

function Credentials({ paint }: {paint:(key:string)=>string}) {
  return <>
    <path d="M16 114Q99 54 226 76M40 127Q141 61 215 93" fill="none" stroke="#70d6d2" opacity=".65"/>
    <g transform="translate(88 16) rotate(12 60 43)">
      <rect width="120" height="86" rx="12" fill={paint('aqua')} stroke="#c1ffff"/>
      <rect width="120" height="86" rx="12" fill="#fff" opacity=".26"/>
    </g>
    <g transform="translate(48 39) skewY(-10)">
      <rect y="15" x="6" width="136" height="100" rx="14" fill={paint('aqua')}/>
      <rect y="11" width="139" height="99" rx="13" fill={paint('glass')} stroke="#fff" strokeWidth="2"/>
      <path d="M1 39V24Q1 12 14 12H126Q138 12 138 24V39" fill={paint('aqua')}/>
      <rect x="51" y="19" width="33" height="11" rx="5.5" fill="#1b7a9a"/>
      <rect x="59" y="-4" width="17" height="31" rx="5" fill="#f6ffff" stroke="#bbf2fa"/>
      <svg x="12" y="47" width="53" height="53" style={{borderRadius:8}}><Illustration index={0}/></svg>
      <path d="M76 57h42M76 72h30M76 86h20" stroke="#44a2bb" strokeLinecap="round" strokeWidth="6"/>
      <path d="M76 72h36M76 86h23" stroke="#a1cfdf" strokeLinecap="round" strokeWidth="6"/>
    </g>
    <g transform="translate(186 110) rotate(14)">
      <circle r="26" fill={paint('aqua')} stroke="#efffff" strokeWidth="3"/>
      <path d="m-11 1 7 7 15-17" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinejoin="round" strokeLinecap="round"/>
    </g>
  </>
}

function Book({paint}: {paint:(key:string)=>string}) {
  return <>
    <path fill="none" stroke="#7997ff" opacity=".44" d="m16 97 107 51 102-43M36 119l82 40 112-46"/>
    <path fill={paint('indigo')} d="m33 60 90 37 80-36v42l-75 39q-5 3-11 0l-84-39Z"/>
    <path fill="#244ec8" d="m33 83 90 41 80-41v18l-80 38-90-38Z"/>
    {[10,7,4,1].map((dy)=><path key={dy} transform={`translate(0 ${dy})`} fill={paint('page')} stroke="#b7c8ff"
      d="M38 56Q81 60 122 93Q158 61 198 56V86Q158 97 122 126Q89 99 38 86Z"/>)}
    <path fill={paint('page')} stroke="white" d="M35 53Q81 52 122 89V125Q89 91 35 83Z"/>
    <path fill={paint('glass')} stroke="white" d="M201 53Q158 52 122 89V125Q156 91 201 83Z"/>
    <path stroke="#94adf6" strokeLinecap="round" strokeWidth="2.5" fill="none" d="M53 65Q80 69 105 89M53 73Q81 78 97 92M143 86Q162 70 184 66M143 94Q160 80 175 77"/>
    <path fill={paint('indigo')} d="m170 80 14-6v36l-7-2-7 9Z"/>
    <path d="m76 36 26 5 24-17 29 18 24-6M102 41l22 24 31-23M127 25l-3 40" fill="none" stroke="#738bef" strokeWidth="1.6"/>
    {[[76,36,4],[102,41,7],[126,24,7],[155,42,6],[179,36,4],[124,65,5]].map(([x,y,r])=>
      <circle key={x} cx={x} cy={y} r={r} fill={paint('indigo')} stroke="#eef4ff" strokeWidth="1.6"/>)}
  </>
}

export function EntryArt({index}:{index:number}) {
  const id=useId()
  const paint=(key:string)=>'url(#'+id+key+')'
  const colors: Record<string,string[]> = {
    glass:['#fff','#d9f4ff','#9ed6ff'], sky:['#f2feff','#8adbff','#449af5'],
    sea:['#73c5fd','#2b7bed','#104db5'], aqua:['#6af0de','#1bc5c1','#007eaa'],
    indigo:['#a7a9ff','#6973f3','#4343c9'], page:['#ffffff','#eff3ff','#c7d5fe'],
  }
  const Subject=[Skyline,Credentials,Book][index]
  return <svg className="hp-art" viewBox="0 0 240 156" aria-hidden="true">
    <defs>
      {Object.entries(colors).map(([key,list])=><linearGradient key={key} id={id+key} x1="0" y1="0" x2=".72" y2="1">
        {list.map((color,i)=><stop key={i} offset={i/2} stopColor={color}/>)}
      </linearGradient>)}
      <radialGradient id={id+'shadow'}><stop stopColor={['#004cc8','#00819a','#4c56bf'][index]} stopOpacity=".4"/>
        <stop offset="1" stopColor="#317ce4" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="130" cy="131" rx="108" ry="20" fill={paint('shadow')}/>
    <Subject paint={paint}/>
    <path d="M44 23q1 8 8 9-7 1-8 8-1-7-8-8 7-1 8-9M211 33q1 6 6 7-5 1-6 6-1-5-6-6 5-1 6-7" fill="#fff"/>
  </svg>
}
