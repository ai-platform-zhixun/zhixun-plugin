import {useState,useRef} from 'react'
import {unzipSync,strFromU8} from 'fflate'
import {levels,gradeNames,targetFor} from './notices.mjs'

async function readJD(file){
 if(file.size>5*1024*1024)throw Error('文件超过 5 MB，请粘贴岗位要求。')
 if(/\.(txt|md)$/i.test(file.name))return file.text()
 if(!/\.docx$/i.test(file.name))throw Error('请上传 DOCX、TXT 或 MD 文件。')
 const name='word/document.xml'
 const raw=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:e=>e.name===name&&e.originalSize<=4000000})[name]
 if(!raw)throw Error('未找到 Word 正文，请粘贴岗位要求。')
 const doc=new DOMParser().parseFromString(strFromU8(raw),'application/xml')
 return Array.from(doc.getElementsByTagNameNS('*','p'),p=>p.textContent).join('\n')
}
const normalize=s=>s.replace(/\s/g,'').toLowerCase()
function parse(text,jobs,idx,c){
 const content=normalize(text)
 const names=jobs.filter(j=>content.includes(normalize(j.name)))
 const job=names.length===1?names[0]:jobs[idx]
 const matches=job.skills.filter(s=>content.includes(normalize(s)))
 const rows=text.split(/[\n。；;]/)
 const targets=gradeNames.map((label,i)=>{
  const line=rows.find(s=>s.includes(label.slice(0,2)))
  const hits=line?levels.filter(level=>line.includes(level)):[]
  return {line:line?.trim(),found:hits.length===1,value:hits.length===1?levels.indexOf(hits[0]):targetFor(c,job)[i]}
 })
 return {targets,matches,job,ambiguous:names.length>1}
}
export function JD({jobs,c,set,close,initialJob}){
 const [idx,choose]=useState(initialJob),[text,edit]=useState(''),[fileName,label]=useState(''),[error,fail]=useState(''),[result,show]=useState(null),[busy,lock]=useState(false)
 const input=useRef(null),job=jobs[idx]
 const reset=()=>{fail('');show(null)}
 const sample=()=>{reset();label('示例 JD');edit([job.name,'岗位必需技能　'+job.skills.join('、'),'初级　熟悉基本流程，能按规范完成工作。','中级　熟练掌握核心技能，能独立处理常见问题。','高级及以上　精通核心技能，能解决复杂问题。'].join('\n'))}
 async function upload(file){
  if(!file)return
  reset();label('');edit('');lock(true)
  try{
   const body=(await readJD(file)).trim()
   if(!body||body.includes('�'))throw Error('没有可识别的文字，请粘贴岗位要求。')
   if(body.length>60000)throw Error('正文过长，请粘贴岗位要求。')
   edit(body);label(file.name)
  }catch(e){fail(e.message.includes('请')?e.message:'无法读取正文，请换文件或直接粘贴要求。')}
  finally{lock(false)}
 }
 return <section className="jdPanel">
  <div className="rowhead"><h3>从岗位 JD 提取要求</h3><button disabled={busy} onClick={sample}>试用示例</button></div>
  <label className="fieldrow">岗位<select value={idx} disabled={busy} onChange={e=>{choose(+e.target.value);reset();edit('');label('')}}>{jobs.map((j,i)=><option key={j.name} value={i}>{j.name}</option>)}</select></label>
  <input ref={input} aria-label="上传 JD 文件" type="file" hidden accept=".txt,.md,.docx" onChange={e=>{upload(e.target.files[0]);e.target.value=''}}/>
  <button className="uploadJD" disabled={busy} onClick={()=>input.current.click()}>{busy?'正在读取':fileName||'上传岗位 JD'} <small>Word (.docx) · TXT · MD</small></button>
  <textarea aria-label="岗位 JD 正文" disabled={busy} value={text} maxLength={60000} onChange={e=>{edit(e.target.value);reset()}} placeholder="也可粘贴岗位职责、必需技能和各职级要求"/>
  <p>本地解析。仅匹配岗位库已有技能和明确的职级用词，原文件不上传。</p>
  {error&&<p role="alert">{error}</p>}
  {!result?<button className="viewBtn saveIt" disabled={!text.trim()||busy} onClick={()=>{
    const data=parse(text,jobs,idx,c)
    if(data.ambiguous){fail('正文包含多个岗位，请每次导入一个岗位。');return}
    if(data.job!==job){fail('正文岗位为'+data.job.name+'，请切换岗位后再导入。');return}
    if(!data.matches.length){fail('未匹配本岗位的必需技能，请核对岗位和技能名称。');return}
    show(data)
  }}>解析岗位要求</button>:<>
  <h3>识别到的技能</h3><div className="picked">{result.matches.map(s=><span key={s}>{s}</span>)}</div>
  <p>以下为该岗位全部必需技能的统一门槛。未识别项沿用原标准。</p>
  {result.targets.map((t,k)=><div key={k}><label className="fieldrow">{gradeNames[k]}{!t.found&&' · 沿用'}<select value={t.value} onChange={e=>show({...result,targets:result.targets.map((x,i)=>i===k?{...x,value:+e.target.value,found:true}:x)})}>{levels.map((l,i)=><option key={l} value={i}>{l}</option>)}</select></label>{t.line&&<small>{t.line.slice(0,110)}</small>}</div>)}
  <button className="viewBtn saveIt" onClick={()=>{set({standard:{...c.standard,[job.name]:result.targets.map(t=>t.value)}});close()}}>确认并应用</button>
  </>}
 </section>
}
