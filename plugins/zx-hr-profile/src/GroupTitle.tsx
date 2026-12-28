// Draw in the host theme. All geometry stays decorative, with a single accessible heading.
function Tower({x,y,scale}:{x:number;y:number;scale:number}) {
  return <g transform={'translate('+x+' '+y+') scale('+scale+')'} stroke="currentColor" strokeWidth=".75">
    <path d="M0 130V9L26 0l52 9v121Z" fill="var(--pr-glass)"/>
    <path d="M0 130V9L26 0v130" fill="currentColor" fillOpacity=".23"/>
    <path d="M4 130V14L26 6l48 8v116Z" fill="currentColor" fillOpacity=".12"/>
    {Array.from({length:22},(_,i)=><path key={i} d={'M4 '+(15+i*5)+'l22 -8 48 8'} fill="none" opacity=".65"/>)}
    {Array.from({length:9},(_,i)=><path key={i} d={'M'+(29+5*i)+' '+(6+i*.84)+'v125'} opacity=".6"/>)}
    <path d="M26 0v130M9 6v124M17 3v127M69 7v123" fill="none" strokeWidth="1.6"/>
    <path d="M28 7l46 8-46 54Z" fill="#fff" fillOpacity=".28" stroke="none"/>
  </g>
}

export function GroupTitle({title,children}:{title?:string;children?:import('react').ReactNode}={}) {
  return <section className="pr-title">
    <svg className="pr-coast" viewBox="0 0 480 120" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({length:12},(_,i)=><path key={i} fill="none" stroke="currentColor" strokeWidth=".8"
        d={'M-5 '+(20+i*5)+'Q90 '+(120+i*2)+' 215 '+(84+i*3)+'T485 134'}/>)}
    </svg>
    <svg className="pr-towers" viewBox="0 0 436 128" aria-hidden="true">
      <path d="M0 125h64V98h14v24h8V86h17v21h10V77h15v37h15V96h21v30H0M299 126V90h17v15h14V68h16v56h7V83h17v32h12V96h12v9h13V71h19v54Z" fill="currentColor" opacity=".16"/>
      <Tower x={230} y={9} scale={1.04}/><Tower x={147} y={27} scale={.89}/>
      <path d="M92 128v-9l64-18 59 7 51-10 86 15v15" fill="var(--pr-glass)" stroke="currentColor"/>
      {[0,1,2,3].map(i=><path key={i} d={'M92 '+(119+i*5)+'l64-18 59 7 51-10 86 15'} fill="none" stroke="currentColor"/>)}
    </svg>
    {children??(title?<h1>{title}</h1>:<h2>大连商品交易所集团画像</h2>)}
  </section>
}
