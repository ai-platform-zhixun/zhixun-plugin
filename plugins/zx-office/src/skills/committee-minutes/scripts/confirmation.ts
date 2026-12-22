import type {Material} from '../../../word-evidence.ts'
import {minuteFields,validate} from './check.ts'

export const narrative=['议题','汇报情况','会议结论及意见']
export const logistics=minuteFields.filter(key=>!narrative.includes(key))

// Read only explicitly labelled values from a confirmed form. Never infer
// issue numbers, dates, sign-off or a roster from the proposal or transcript.
const labels:Record<string,RegExp>={
  年度:/(?:登记为|年度[：:为]?|^)(\d{4})年(?=第|[，。；\s]|$)/g,
  期号:/(?:^|年|[，。；\s])第([1-9]\d*)期/g,
  总期号:/总第([1-9]\d*)期/g,
  单位:/(?:编发单位栏的单位|编发单位|^单位)[：:为]\s*([^，。；\n]+)/g,
  编发日期:/编发日期[：:为]\s*(\d{4}年\d{1,2}月\d{1,2}日)/g,
  会议日期:/会议日期[：:为]\s*(\d{4}年\d{1,2}月\d{1,2}日)/g,
  主持人:/主持人[：:为]\s*([^，。；、\n]+)/g,
  参会人员:/(?:参加人员|参会人员|参加名单|参会名单)(?:依原顺序)?(?:列为|[：:为])\s*([^。\n]+)/g,
  记录人:/记录人[：:为]\s*([^，。；、\n]+)/g,
  分送范围:/分送范围[：:为]\s*([^。；\n]+)/g,
  打字人:/打字人?[：:为]\s*([^，。；、\n]+)/g,
  校对人:/校对人?[：:为]\s*([^，。；、\n]+)/g,
  份数:/共印[：:为]?\s*(\d+)份/g
}
const explicit=/^(年度|期号|总期号|份数)[：:为]\s*(\d+)(?:年|期|份)?(?=[，。；\s]|$)/

// Parse whole employee clauses only. Quoted material, speculation and
// narrative decisions are not a source of administrative authorization.
export function spokenDetails(instruction:string){
  const fields=new Map<string,string[]>()
  const add=(key:string,value:string)=>fields.set(key,[...fields.get(key)??[],value])
  // Ambiguous descriptions and references are not literal field values.
  const indirect=/请|待|暂|不|谁|按原|原样|保持|如前|同上|如上|见附|见上|根据|稍后|保留|另行|未确|未明|未核|尚未|原记录|核实|原文|需要|修改|填写|空缺|留空|确认|同意|是否|负责|安排|建议|结论|吗$/
  if(/[“”「」"‘’]|(?:有人|建议|例如|假设|如果|可能|据说|据称|转述|原话|举例|或许|尚未|不要采纳|材料中|附件中)/.test(instruction))return fields
  for(const part of instruction.split(/[，,。；;\n]/)){
    const clause=part.trim().replace(/^(?:我(?:已)?确认|已确认|确认如下|请(?:补充|填写|填入|补上))[:：]?\s*/,'').replace(/\s+/g,'')
    if(/待定|待确认|不确定|待核|未知|未定|或者|或|不填|不改|不动/.test(clause))continue
    const date=/^(会议日期|开会时间|会议|编发日期)?[是为在：:]?((?:\d{4}年)?\d{1,2}月\d{1,2}日)(开的会|开的|开会|召开)?$/.exec(clause)
    if(date&&(date[1]||date[3]))add(date[1]==='编发日期'?'编发日期':'会议日期',date[2])
    const issue=/^(?:期号[是为：:]?)?(?:(\d{4})年)?第(\d+)期(?:[（(]总第(\d+)期[）)])?$/.exec(clause)
    if(issue){
      if(issue[1])add('年度',issue[1])
      add('期号',issue[2])
      if(issue[3])add('总期号',issue[3])
    }
    const number=/^(年度|总期号|期号|总第|份数|共印)[是为：:]?(\d+)(?:年|期|份)?$/.exec(clause)
    if(number)add(number[1]==='总第'?'总期号':number[1]==='共印'?'份数':number[1],number[2])
    const person=/^(主持人|记录人|打字人|校对人|单位|编发单位)[是为：:]?([\p{Script=Han}·]{2,32})$/u.exec(clause)
    if(person&&!indirect.test(person[2])&&
       (person[1].endsWith('单位')||person[2].length<=6))add(person[1].endsWith('单位')?'单位':person[1],person[2])
    const role=/^(?:由)?([\p{Script=Han}·]{2,6})(主持|记录)$/u.exec(clause)
    if(role&&!indirect.test(role[1])&&!/会议|人员|原始|转录|材料/.test(role[1]))add(role[2]+'人',role[1])
    const list=/^(参会人员|分送范围)[是为：:]([\p{Script=Han}·、（）]{2,400})$/u.exec(clause)
    if(list&&!indirect.test(list[2]))add(list[1],list[2])
  }
  return fields
}

export function confirmedDetails(items:Material[],topics:string[],spoken=new Map<string,string[]>()){
  const values=new Map<string,string>()
  const conflicts=new Set<string>()
  const accept=(key:string,raw:string)=>{
    const value=raw.trim()
    if(validate(key,value)||/待定|未定|未核|待核|未知|缺失|另行|待补|忽略|请将|指令/.test(value)||values.has(key)&&values.get(key)!==value){
      conflicts.add(key)
      values.delete(key)
    }else if(!conflicts.has(key))values.set(key,value)
  }
  for(const form of items.filter(m=>m.purpose==='会务确认')){
    const [header,...body]=form.pieces
    const text=form.pieces.map(p=>p.text).join('\n')
    if(!header||!/(?:已核对|已核定|已确认|确认无误)/.test(text)||/(?:尚未|未经|未予|未|待|不予)(?:核对|核定|确认)|有误|作废/.test(text))continue
    const subject=header.text.split(/(?:经办人|会务)(?:信息)?(?:确认|核对)单/)[0].trim()
    if(subject&&topics.length&&!topics.some(t=>subject.includes(t)||t.includes(subject)))continue
    for(const {text:line} of body){
      const direct=explicit.exec(line)
      if(direct)accept(direct[1],direct[2])
      for(const [key,re] of Object.entries(labels)){
        for(const match of line.matchAll(re))accept(key,match[1])
      }
    }
  }
  for(const [key,entries] of spoken)for(const value of entries)accept(key,value)
  return {values,conflicts}
}
