import type { Data } from './analysis'

// Local coordinates in the projection used by the shared China base map.
export const cityPoint:Record<string,[number,number]>={
  北京:[116.41,39.9],上海:[121.47,31.23],郑州:[113.63,34.75],深圳:[114.06,22.54],广州:[113.26,23.13],
  哈尔滨:[126.63,45.75],长春:[125.32,43.82],青岛:[120.38,36.07],武汉:[114.31,30.59],成都:[104.07,30.57],
  西安:[108.94,34.34],济南:[117,36.65],苏州:[120.59,31.3],杭州:[120.16,30.27],南京:[118.8,32.06]
}
export function destinations(x:Data,annual=false){
  const cities=new Map<string,{city:string;visits:number;days:number;purposes:Map<string,number>}>()
  for(const row of x.facts?.destinations??[]){
    const date=String(row.月份)
    if(annual?!/^2026-(0[1-9]|1[01])$/.test(date):date!=='2026-11')continue
    const city=String(row.城市||'未登记'),purpose=String(row.目的||'未登记')
    const item=cities.get(city)??{city,visits:0,days:0,purposes:new Map<string,number>()}
    const n=Number(row.人次)
    if(!Number.isFinite(n)||n<=0)continue
    item.visits+=n
    item.days+=Number(row.人天)||0
    item.purposes.set(purpose,(item.purposes.get(purpose)??0)+n)
    cities.set(city,item)
  }
  return [...cities.values()].sort((a,b)=>b.visits-a.visits||b.days-a.days||a.city.localeCompare(b.city,'zh'))
}
export function destinationDetail(x:Data,annual=false) {
  const items=destinations(x,annual)
  const unit=x.person?' 次':' 人次'
  return (annual?'1—11 月':'11 月')+(items.length?'出差 '+items.reduce((a,b)=>a+b.visits,0)+unit+'。'+
    items.map(t=>t.city+' '+t.visits+unit+'（'+[...t.purposes].map(([p,n])=>p+' '+n+unit).join('、')+'）').join('，')+'。':'未登记出差。')
}
