type Month={month:string;rate:number|null}
export function loadHistory(rows:Month[],end:string){
  const count=/^\d{4}-(0[1-9]|1[0-2])$/.test(end)?6:0
  const finish=Number(end.slice(0,4))*12+Number(end.slice(5))-1
  const months=Array.from({length:count},(_,i)=>{
    const key=finish-count+i+1
    const month=Math.floor(key/12)+'-'+String(key%12+1).padStart(2,'0')
    const matches=rows.filter(row=>row.month===month)
    const rate=matches.length===1?matches[0].rate:null
    return {month,value:rate!=null&&Number.isFinite(rate)&&rate>=0?rate:null,i}
  })
  const runs:{month:string;value:number;i:number}[][]=[]
  for(const {month,value,i} of months){
    if(value==null)continue
    if(i===0||months[i-1].value==null)runs.push([])
    runs.at(-1)!.push({month,value,i})
  }
  const data=runs.flat().map(m=>m.value)
  if(!data.length)return {months,runs,min:0,max:100}
  const low=Math.min(...data),high=Math.max(...data)
  const unit=[1,2,5,10,20,25,50,100].find(n=>n*3>=high-low)??Math.ceil((high-low)/3)
  const min=Math.max(0,Math.floor(low/unit-.48)*unit)
  const max=Math.max(min+3*unit,Math.ceil(high/unit+.7)*unit)
  return {months,runs,min,max}
}

export const levels=['精通','熟练','熟悉','了解']
type Skill={name:string;level:string;active:boolean}
type Word=Skill&{x:number;y:number;size:number;vertical:boolean;width:number;height:number}
type Measure=(name:string,size:number,weight:number)=>number
export const weight=(level:string)=>level==='精通'?700:level==='熟练'?620:510

// Fit measured text into an ellipse. Try smaller type for the whole group before omitting a word.
export function layoutSkills(source:Skill[],width:number,height:number,measure:Measure):Word[]{
  if(!source.length||width<1||height<1)return []
  const rank=(a:Skill)=>levels.includes(a.level)?levels.indexOf(a.level):levels.length
  const words=source.filter(s=>s.name.trim()).sort((a,b)=>rank(a)-rank(b)||Number(b.active)-Number(a.active))
  if(!words.length)return []
  // Keep the central skill legible when a dense cloud needs smaller surrounding words.
  const first=words[0]
  const focusSize=measure(first.name,22,weight(first.level))+9<=width&&height>=33?22:14
  let best:Word[]=[]
  const unit=Math.min(46,Math.max(29,Math.sqrt(width*height/Math.max(7,words.length))*.36))
  for(const scale of [1,.91,.82,.74,.66,.58,.5]){
    const placed:Word[]=[]
    const gap=scale<.8?4:7
    for(const [i,s] of words.entries()){
      const size=Math.max(i===0?focusSize:14,Math.round(unit*scale*([1,.77,.57,.45][rank(s)]??.45)*(i===0?1.12:1)))
      const w=Math.ceil(measure(s.name,size,weight(s.level)))+gap+2,h=Math.ceil(size*1.16)+gap
      const upright=i>=3&&i%4===0&&w<height*.63&&s.name.length<=7
      let selected:Word|undefined
      const options=upright?[true,false]:[false]
      for(const vertical of options){
        const bw=vertical?h:w,bh=vertical?w:h
        if(bw>width||bh>height)continue
        // Deterministic elliptical spiral keeps the central skill stable during a resize.
        for(let step=0;step<1450;step++){
          const radius=Math.sqrt(step/1450)*.68
          const angle=step*2.39996323+i*1.21
          const x=width/2+Math.round(Math.cos(angle)*radius*width)
          const y=height/2+Math.round(Math.sin(angle)*radius*height)
          if(x<bw/2||x+bw/2>width||y<bh/2||y+bh/2>height)continue
          if(placed.some(b=>Math.abs(x-b.x)*2<bw+b.width&&Math.abs(y-b.y)*2<bh+b.height))continue
          selected={...s,size,x,y,width:bw,height:bh,vertical}
          break
        }
        if(selected)break
      }
      if(selected)placed.push(selected)
    }
    if(placed.length>best.length)best=placed
    if(placed.length===words.length)break
  }
  return best
}
