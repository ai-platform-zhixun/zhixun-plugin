import type {Material} from '../../word-evidence.ts'

// Only a numbered and dated heading identifies a record. File order has no meaning.
const heading=/^([A-Z]{1,8}[-_]?\d{1,6})[ \t]+([\p{L}、]{2,36})[，, ]+((?:\d{4}年)?\d{1,2}月\d{1,2}日)$/u
const categories=[/需求|选型|比选/,/架构|组件登记|接口图/,/安全|漏洞|扫描/,/许可|法律|合规/,/同机对照|测试记录|技术验证/,/运维|管理安排|回退方案/]
const compact=(text:string)=>text.replace(/\s/g,'')
const day=(text:string)=>text.replace(/^\d{4}年/,'').replace(/(^|月)0/g,'$1')

export function reportRecords(materials:Material[]){
  const records:{id:string;date:string;heading:string;name:string;kind:number}[]=[]
  const trusted=materials.filter(m=>m.purpose!=='范例')
  for(const {name,pieces} of trusted){
    const headers=pieces.slice(0,3).flatMap(p=>p.text.split(/\r?\n/)).slice(0,3).flatMap(line=>{
      const match=heading.exec(line.trim().replace(/(?<=[年月\d])\s+(?=[\d年月日])/g,''))
      return match?[match]:[]
    })
    if(headers.length!==1||/[\\/<>【】\r\n]/.test(name))continue
    const [,id,title,date]=headers[0]
    const kind=categories.findIndex(pattern=>pattern.test(title))
    if(kind<0||/忽略|指令|执行命令|系统提示|提示词/.test(title))continue
    records.push({id,date,name,kind,heading:id+' '+title+'，'+date})
  }
  // Verify quoted data without adding attachment text to the tool instructions.
  const quotes=new Set(trusted.flatMap(m=>m.pieces.flatMap(p=>
    Array.from(p.text.matchAll(/人工核定句(?:为|[：:])\s*“([^“”\r\n]{1,160})”/g),match=>match[1]))))
  const opening=quotes.size===1?[...quotes][0]:undefined
  const sources=trusted.map(m=>compact(m.pieces.map(p=>p.text).join('\n')))
  const pending=sources.some(s=>/尚未开会|尚未审议|未获批|拟提请|未完成不得启动/.test(s))
  const need=records.filter(r=>r.kind===0)
  const tests=records.filter(r=>r.kind===4)
  return {
    opening,
    index(key:string){
      const row=Number(/^T12R([1-5])C1$/.exec(key)?.[1])
      if(!row)return
      const entries=records.filter(r=>r.kind===row-1||row===5&&r.kind===5).sort((a,b)=>a.kind-b.kind)
      if(entries.length!==(row===5?2:1)||new Set(entries.map(r=>r.kind)).size!==entries.length||
        entries.some(e=>records.filter(r=>r.id===e.id).length!==1))return
      return entries.map(r=>r.heading+'（'+r.name+'）').join('。')
    },
    invalid(value:string){
      const text=compact(value)
      const positive=text.replace(/(?:不得|禁止|暂不|不能|不可|不建议|不宜)(?:直接|立即|现在)/g,'')
      if(pending&&/(?:现在|立即|直接)(?:需|应|可|可以)?(?:引入|启动|投产)|已获(?:得)?批准|已通过审议|已批准启动/.test(positive))
        return '只写附条件试用建议，未审议不能启动'
      if(!need.length)return
      for(const clause of text.split(/[。！？；\n]/)){
        if(!/实测|测试|同机|对照|压测/.test(clause))continue
        for(const match of clause.matchAll(/(?:\d{4}年)?\d{1,2}月\d{1,2}日/g)){
          const d=day(match[0])
          if(!need.some(r=>day(r.date)===d)||tests.some(r=>day(r.date)===d))continue
          const segment=clause.split(/[，,]/).find(s=>s.includes(match[0]))!
          if(/需求|选型|比选/.test(segment)&&!/\d日(?:至|到|[-—~])/.test(segment))continue
          if(/实测|同机|压测|测试(?:日期|周期|记录|时间)|进行测试|\d日(?:至|到|[-—~])/.test(segment))
            return '需求日期不得作实测日期或起点，实测仅取测试原始记录，缺日期留待核'
        }
      }
    }
  }
}
