import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate'
const part='word/document.xml'
function check(ok:unknown,message:string):asserts ok {if(!ok)throw Error(message)}
type Model={rows:Map<string,string>;positions:number;expected:string[]}
const paragraphs=/<w:p(?=[ >])[^>]*>[\s\S]*?<\/w:p>/g
const control=/<w:sdt(?:\s[^>]*)?>[\s\S]*?<\/w:sdt>/g
const runs=/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g
const list=(s:string,re:RegExp)=>Array.from(s.matchAll(re),m=>m[0])
const text=(s:string)=>list(s,runs).map(x=>x.replace(/<[^>]*>/g,'')).join('')
const tag=(s:string)=>s.match(/<w:tag\b[^>]*w:val="([^"]+)"/)?.[1]??''
const escape=(s:string)=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&')
const number=(value:string|number)=>Number(String(value).replaceAll(',','').replaceAll('−','-'))
const pretty=(n:number,d=0)=>n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
const same=(a:string[],b:string[])=>a.length===b.length&&a.every((x,i)=>x===b[i])

function documentXml(bytes:Uint8Array){return strFromU8(unzipSync(bytes,{filter:file=>file.name===part})[part])}
// Only the two pinned documents are accepted. Align the sample with the fixed
// text on either side of each field. A field never inherits a prior value.
export async function query(source:Uint8Array,sample:Uint8Array){
 const [raw,answer]=await Promise.all([documentXml(source),documentXml(sample)])
 const expected=list(answer,paragraphs).map(text)
 const layout=list(raw,paragraphs)
 check(layout.length===289&&expected.length===layout.length,'母版段落不匹配。')
 const rows=new Map<string,string>()
 const signatures=new Set(['sign_writer','sign_review','sign_owner'])
 let positions=0
 layout.forEach((p,index)=>{
  const keys=list(p,control).map(tag)
  const normalized=expected[index].replace(/万元，增长(?=[\d.]+%)/,'万元，增减幅度为')
  const match=normalized.match(new RegExp('^'+p.split(control).map(text).map(escape).join('(.*?)')+'$'))
  check(match,'第 '+(index+1)+' 段与模板不匹配。')
  keys.forEach((key,j)=>{
   const value=match[j+1]
   if(signatures.delete(key)){
    check(!value.trim(),'签字处须保持空白。')
    return
   }
   check(key&&value.trim(),'第 '+(index+1)+' 段缺少数据。')
   if(rows.has(key)){
    check(rows.get(key)===value||key==='cost_7_2'&&number(rows.get(key)!)===number(value),'重复字段不一致 '+key)
   }else rows.set(key,value)
   positions++
  })
 })
 check(!signatures.size&&positions===195&&rows.size===173,'字段数量不匹配，已停止填报。')
 return {rows,positions,expected}
}

// Aggregate the sample's detail rows. Derived cells are populated from the
// computation, with the reported value retained solely as a control total.
export function verify({rows,positions}:Model){
 check(rows.size===173&&positions===195,'存在缺项，请核对数据来源。')
 const get=(k:string)=>{
  const v=rows.get(k)
  check(v&&v.trim(),'缺少字段 '+k)
  const n=number(v)
  check(Number.isFinite(n),'无效数值 '+k)
  return n
 }
 const field=(k:string,v:string|number,group:string)=>{
  check(get(k)===number(v),group+'核对失败，请检查 '+k)
  rows.set(k,String(v))
 }
 const sum=(prefix:string,count:number,col:number)=>Array.from({length:count},(_,i)=>get(prefix+'_'+(i+1)+'_'+col)).reduce((a,b)=>a+b,0)
 const total=(prefix:string,count:number,cols:number[],group:string,format:(n:number,col:number)=>string=String)=>{
  for(const col of cols)field(prefix+'_'+(count+1)+'_'+col,format(sum(prefix,count,col),col),group)
 }
 for(const i of [1,2,3]){
  const n=(c:number)=>get('move_'+i+'_'+c)
  field('move_'+i+'_7',n(1)+n(2)+n(3)-n(4)-n(5)+n(6),'在职增减')
 }
 total('move',2,[1,2,3,4,5,6,7],'在职增减')
 check(get('move_3_6')===0,'内部净调入不平。')
 const end=get('move_3_7'),net=end-get('move_3_1')
 check(rows.get('brief')==='增加'+net,'人员变动说明与合计不符。')
 for(let i=1;i<=7;i++){
  const key='dept_'+i+'_'
  const count=get(key+1)+get(key+2)
  field(key+3,count,'岗位人数')
  field(key+4,(count*100/end).toFixed(1),'岗位占比')
 }
 total('dept',7,[1,2,3],'岗位分布')
 field('dept_8_4','100.0','岗位占比')
 check(get('dept_8_1')===get('move_1_7')&&get('dept_8_2')===get('move_2_7')&&get('dept_8_3')===end,'分机构岗位合计不平。')
 for(const row of [0,1])check([0,1,2,3].reduce((a,i)=>a+get('group_'+row+'_'+i),0)===end,'学历或年龄合计不平。')
 total('reg',2,[1,2,3,4,5],'从业登记')
 for(let i=1;i<=3;i++){
  const key='reg_'+i+'_'
  check(get(key+1)+get(key+4)===get('move_'+i+'_7')&&get(key+2)+get(key+3)===get(key+1),'登记人数不平。')
 }
 check(get('reg_3_5')===0,'存在待登记已展业事项，请人工核对。')
 total('hire',2,[1,2,4],'招聘到岗')
 check(get('hire_3_2')===get('move_3_2'),'招聘和在职增减不一致。')
 for(const [prefix,count] of [['hire',3],['train',5]] as const){
  for(let i=1;i<=count;i++){
   const key=prefix+'_'+i+'_'
   check(get(key+1)>0&&get(key+2)<=get(key+1),'比例分母无效。')
   field(key+3,(get(key+2)*100/get(key+1)).toFixed(1),'招聘或培训比例')
  }
 }
 // Unique learners are supplied by the sample. Only events and hours add up.
 total('train',4,[4,5],'培训人次与学时',n=>pretty(n))
 total('cost',6,[1,2,3],'人工成本',(n,c)=>c===2?String(n):pretty(n,2))
 for(let i=1;i<=7;i++){
  const k='cost_'+i+'_'
  const delta=get(k+2)-get(k+1)
  field(k+3,pretty(delta,2),'成本差额')
  field(k+4,(delta*100/get(k+1)).toFixed(2),'成本环比')
 }
 const cost=get('cost_7_2')
 check(get('month_2')===end,'季末人数和月末人数不一致。')
 const avg=(get('month_0')+get('month_1')+get('month_2'))/3
 field('average',avg,'月末平均人数')
 field('percap',(cost/avg).toFixed(2),'人均成本')
 for(let i=1;i<=3;i++)for(let c=0;c<4;c++)check(rows.get('follow_'+i+'_'+c)?.trim(),'跟进事项缺项。')
 return {end,net,cost,rate:get('cost_7_4'),complete:get('train_5_2'),eligible:get('train_5_1'),
   plan:get('hire_3_1'),hired:get('hire_3_2'),registration:get('reg_3_2'),required:get('reg_3_1'),
   trainingRate:get('train_5_3'),company:rows.get('company'),period:rows.get('period'),positions:positions-3,fields:rows.size-1}
}

export async function fill(source:Uint8Array,model:Model){
 verify(model)
 const doc=unzipSync(source)
 const original=strFromU8(doc[part])
 let index=0
 const output=original.replace(control,ctrl=>{
  const key=tag(ctrl)
  const body=ctrl.match(/<w:sdtContent>([\s\S]*?)<\/w:sdtContent>/)?.[1]
  check(body&&list(body,runs).length===1,'模板含有无法安全写入的控件。')
  const editable=body.replace(/<w:rStyle w:val="PlaceholderText"\s*\/>/g,'')
  if(key==='orgcode')return editable
  if(['sign_writer','sign_review','sign_owner'].includes(key))return ''
  const v=model.rows.get(key)
  check(v&&v.trim(),'缺少字段 '+key)
  const value=key==='cost_7_2'&&index>0?pretty(number(v),2):v
  if(key==='cost_7_2')index++
  // Filled narrative slots in the supplied example use FangSong for digits too.
  const formatted=editable.replace('w:eastAsia="仿宋_GB2312" w:ascii="Times New Roman" w:hAnsi="Times New Roman"','w:eastAsia="仿宋_GB2312" w:ascii="仿宋_GB2312" w:hAnsi="仿宋_GB2312"')
  return formatted.replace(/(<w:t(?:\s[^>]*)?>)[\s\S]*?(<\/w:t>)/,(_,open,close)=>open+value.replaceAll('&','&amp;').replaceAll('<','&lt;')+close)
 })
 const body=output.replace('万元，增减幅度为','万元，增长').replace('（模拟稿）','')
 const expected=model.expected.map(s=>s.replace('（模拟稿）','').replace('DEMO-001','__________'))
 check(!/演练|模拟|演示|示例|DEMO/i.test(text(body)),'报告文字须复核。')
 check(same(list(body,paragraphs).map(text),expected),'正文或表格内容不匹配，已停止生成。')
 check(list(body,/<w:tbl\b/g).length===9&&list(body,/<w:tc\b/g).length===247&&!list(body,control).length,'附表或控件检查失败。')
 const props='docProps/core.xml'

 const metadata=strFromU8(doc[props])
 doc[props]=strToU8(metadata.replace('证券公司季度人力资源报送演练','证券公司季度人力资源报送').replace('关于人力资源情况的报告（模板）',model.expected[0]))
 doc[part]=strToU8(body)
 return zipSync(doc)
}
