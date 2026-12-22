export const skillName='技术架构委员会会议纪要'
export const prefix='ZxMinutes1'
export const sections={
  Guard:'保管提示',Board:'委员会名称',Title:'文种',Issue:'期号栏',Imprint:'编发栏',Brief:'会议概况',
  Resolution:'会议意见',Chair:'主持',Attendees:'参加',Record:'记录',Copies:'分送',Print:'印制栏'
}
export type Key=keyof typeof sections
export type Line={key:Key;text:string;pos:number;length:number;format?:string}
export type Finding={message:string;from:number;to:number;field?:string}
const places:Record<string,Key[]>={
  年度:['Issue'],期号:['Issue'],总期号:['Issue'],单位:['Imprint'],编发日期:['Imprint'],会议日期:['Brief'],
  主持人:['Brief','Chair'],议题:['Brief'],汇报情况:['Brief'],会议结论及意见:['Resolution'],
  参会人员:['Attendees'],记录人:['Record'],分送范围:['Copies'],打字人:['Print'],校对人:['Print'],份数:['Print']
}
export const minuteFields=Object.freeze(Object.keys(places))
const date=/^(\d{4})年(\d{1,2})月(\d{1,2})日$/
function validDate(s:string){
  const match=date.exec(s)
  if(!match)return false
  const [y,m,d]=match.slice(1).map(Number)
  const day=new Date(Date.UTC(y,m-1,d))
  return day.getUTCFullYear()===y&&day.getUTCMonth()===m-1&&day.getUTCDate()===d
}
export function validate(field:string,value:string){
  if(!Object.hasOwn(places,field)||!value.trim()||/[\u0000-\u001f【】]/.test(value)||value.length>4000)return '请填写单段文字，勿包含占位符'
  if(field.endsWith('日期')&&!validDate(value))return '请输入有效日期，如 2027年3月15日'
  if(field==='年度'&&!/^[1-9]\d{3}$/.test(value))return '请填写四位年度'
  if(field.endsWith('期号')&&!/^[1-9]\d*$/.test(value))return '期号须为正整数'
  if(field==='份数'&&!/^(0|[1-9]\d*)$/.test(value))return '份数须为非负整数'
  return ''
}

export function rosterWarning(names:string[]){
  // Count list entries, dropping department labels before parenthesised groups.
  // This is a pagination warning only. Never rewrite or truncate the roster.
  const people=names.flatMap(line=>line.replace(/\s/g,'').replace(/^参加[：:]/,'')
    .replace(/[^、,，;；()（）]+[（(]/g,'、').split(/[、,，;；）)]+/).filter(Boolean))
  return people.length>20?'参加名单可能超过 20 人，请逐人核对并检查分页和末栏':''
}

export function inspect(lines:Line[]){
  const findings:Finding[]=[]
  const slots:Record<string,Finding[]>=Object.create(null)
  const report=(line:Line,message:string)=>findings.push({message,from:line.pos,to:line.pos+line.length})
  const groups=new Map<Key,Line[]>()
  const occurrences=new Set<string>()
  const ambiguous=new Set<string>()
  for(const line of lines){
    const group=groups.get(line.key)??[]
    group.push(line)
    groups.set(line.key,group)
    if(!line.text.trim())report(line,sections[line.key]+'为空')
    if(line.format)report(line,sections[line.key]+' · '+line.format)
    for(const item of line.text.matchAll(/【([^【】\n]{1,60})】/g)){
      const field=item[1]
      if(line.key==='Guard'&&field==='注意保管')continue
      const from=line.pos+item.index
      const issue={message:'待填 · '+field,from,to:from+item[0].length,field}
      if(Object.hasOwn(places,field)&&places[field].includes(line.key)){
        const id=line.key+'/'+field
        if(occurrences.has(id))ambiguous.add(field)
        occurrences.add(id)
        const positions=slots[field]??=[]
        positions.push(issue)
      }else report(line,sections[line.key]+'含未识别的占位内容')
    }
  }
  for(const key of Object.keys(sections) as Key[]){
    const group=groups.get(key)
    if(!group)findings.push({message:'缺少'+sections[key],from:0,to:0})
    else if(group.length>1&&!['Brief','Resolution','Attendees'].includes(key))report(group[1],sections[key]+'重复')
  }
  for(const [field,targets] of Object.entries(slots)){
    if(ambiguous.has(field)){
      findings.push({...targets[0],message:field+'位置重复，请手工核实',field:undefined})
      delete slots[field]
    }else findings.push(targets[0])
  }
  const check=(key:Key,pattern:RegExp,message:string)=>{
    const line=groups.get(key)?.[0]
    if(line&&!pattern.test(line.text.replace(/\s/g,'')))report(line,message)
  }
  check('Guard',/^【注意保管】$/,'请核对保管提示')
  check('Board',/^技术架构委员会$/,'请核对委员会名称')
  check('Title',/^会议纪要$/,'请核对文种')
  check('Issue',/^(?:【年度】|\d{4})年第(?:【期号】|[1-9]\d*)期（总第(?:【总期号】|[1-9]\d*)期）$/,'请核对年度、期号和总期号')
  for(const [key,label] of [['Chair','主持'],['Attendees','参加'],['Record','记录'],['Copies','分送']] as const)
    check(key,new RegExp('^'+label+'[：:].+'),'请核对'+label+'栏')
  const attendees=groups.get('Attendees')??[]
  const warning=rosterWarning(attendees.map(line=>line.text))
  if(warning)report(attendees[0],warning)
  check('Print',/^打字[：:].+校对[：:].+共印[：:](?:【份数】|0|[1-9]\d*)份$/,'请核对打字、校对和印数')
  const brief=groups.get('Brief')?.[0],chair=groups.get('Chair')?.[0]
  if(brief&&chair){
    const name=chair.text.split(/[：:]/).at(-1)?.trim()
    if(name&&!name.includes('【')&&!brief.text.includes('【主持人】')&&!brief.text.split('主持')[0].includes(name))
      report(brief,'正文与主持栏姓名需核对')
  }
  for(const key of ['Imprint','Brief'] as const){
    const line=groups.get(key)?.[0]
    if(!line)continue
    const s=line.text.replace(/\s/g,'')
    if(key==='Imprint'&&!/^.+技术架构委员会/.test(s))report(line,'请核对编发单位')
    if(!s.includes(key==='Brief'?'【会议日期】':'【编发日期】')&&!validDate(s.match(/\d{4}年\d{1,2}月\d{1,2}日/)?.[0]??''))report(line,sections[key]+'的日期缺失或无效')
  }
  return {findings,slots}
}
