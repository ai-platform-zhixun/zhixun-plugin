import type {Material} from '../../word-evidence.ts'

function revisionDate(text:string){
  const parts=/^(\d{4})[-./年](\d{1,2})[-./月](\d{1,2})日?$/.exec(text.replace(/\s/g,''))
  if(!parts)return
  const [year,month,day]=parts.slice(1).map(Number)
  const date=new Date(Date.UTC(year,month-1,day))
  if(date.getUTCFullYear()===year&&date.getUTCMonth()+1===month&&date.getUTCDate()===day)return date
}

const codes=new Map([['创建','C'],['修改','M'],['修订','M'],['删除','D']])
function statusCode(value:string){
  const pair=/^([CMD])[（(](创建|修改|修订|删除)[）)]$/.exec(value)
  return pair&&codes.get(pair[2])===pair[1]?pair[1]:value
}
// Match one continuous registration entry. Never import new prose from a
// source, or combine a name and description not attested together there.
function reconcile(rows:string[][],date:Date,materials:Material[]){
  const [version,label,,when]=rows[0]
  const status=statusCode(label)
  let verified:string[]|undefined
  for(const source of materials){
    if(source.purpose==='范例')continue
    for(const {text} of source.pieces){
      const entries=text.replace(/\s/g,'').matchAll(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日([\p{L}·]{1,24}?)(创建|修改|修订|删除)([vV]?\d+(?:\.\d+)+)[（(]([^()（）]{1,280})[）)]/gu)
      for(const [,year,month,day,name,action,ver,note] of entries){
        if(version!==ver||codes.get(action)!==status||year&&Number(year)!==date.getUTCFullYear()||
           Number(month)!==date.getUTCMonth()+1||Number(day)!==date.getUTCDate())continue
        const author=rows.find(row=>row[4]===name||row[4]===name+' '+status)
        const description=rows.find(row=>row[2]===note||rows.length>1&&row[2].startsWith(note+'，'))
        if(!author||!description)return
        if(verified&&(verified[4]!==name||verified[2]!==note))return
        verified=[version,status,note,when,name]
      }
    }
  }
  return verified
}

export function orderedRevisions(rows:string[][],materials:Material[]){
  const unique=[...new Map(rows.map(values=>[JSON.stringify(values),values])).values()]
  const entries:{values:string[];date:Date}[]=[]
  for(const values of unique){
    const date=revisionDate(values[3])
    if(!date)return unique
    entries.push({values,date})
  }
  entries.sort((a,b)=>a.date.getTime()-b.date.getTime())
  const result:string[][]=[]
  const merged=new Set<string[]>()
  for(const {values,date} of entries){
    if(merged.has(values))continue
    const group=entries.filter(e=>e.date.getTime()===date.getTime()&&
      e.values[0]===values[0]&&statusCode(e.values[1])===statusCode(values[1])).map(e=>e.values)
    // A model may repeat the status in the author cell even for a single row.
    const repeatedStatus=values[4].endsWith(' '+statusCode(values[1]))
    const resolved=group.length>1||repeatedStatus?reconcile(group,date,materials):undefined
    if(resolved)for(const row of group)merged.add(row)
    result.push(resolved??values)
  }
  return result
}
