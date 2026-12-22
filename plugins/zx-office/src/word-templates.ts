export type WordTemplate={
  id:string
  title:string
  category:string
  tone:'notice'|'plain'
  text:string
}

export const reviewTitle='技术管理委员-开源引入模板'
export const wordTemplates:WordTemplate[]=[
  {id:'committee-minutes',title:'技术架构委员会会议纪要',category:'会议管理',tone:'notice',
    text:['【注意保管】','# 技术架构委员会','# 会议纪要','【年度】 年第 【期号】 期（总第 【总期号】 期）',
      '技术架构委员会　　【编发日期】','【会议日期】，技术架构委员会【主持人】主持召开会议，就【议题】进行讨论。【汇报情况】',
      '【会议结论及意见】','主　持：【主持人】','参　加：【参会人员】','记录：【记录人】','分送：【分送范围】',
      '打字：【打字人】　校对：【校对人】　共印：【份数】 份'].join('\n')},
  {id:'open-source-review',title:reviewTitle,category:'技术评估',tone:'plain',
    text:'# 【项目名称】\n# 【组件名称】 开源技术准入评估报告\n文件修订记录\n目录\n背景与引入必要性\n技术评估\n法律合规审查\n引入后管理方案\n风险评估及应对措施\n评估结论及提请审议事项\n附录'},
]

export const categories=['全部',...new Set(wordTemplates.map(item=>item.category))]

export function matchesWordTemplate(item:WordTemplate,query:string){
  const alias=item.id==='committee-minutes'?'技委会纪要':item.id==='open-source-review'?'技术架构委员会 技委会 开源评估 开源引入 开源技术引入评估报告 开源准入':''
  return (item.title+' '+item.category+' '+alias).toLowerCase().includes(query.trim().toLowerCase())
}

export function visitLabel(time:number|undefined,now:number){
  if(!time||time>now)return ''
  const minutes=Math.floor((now-time)/60000)
  if(minutes<1)return '刚刚'
  if(minutes<60)return minutes+' 分钟前'
  if(minutes<1440)return Math.floor(minutes/60)+' 小时前'
  return new Date(time).toLocaleDateString('zh-CN')
}

export function personalTemplate(title:string,body:string):WordTemplate{
  if(!title.trim()||!body.trim()||title.length>48||body.length>12000||/[\0\r\n]/.test(title)||body.includes('\0'))throw Error('请填写模板名称和正文，名称限 48 字，正文限 12000 字。')
  const id=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
  return {id:'personal-'+id,title:title.trim(),text:body.trim(),category:'我的模板',tone:'plain'}
}
