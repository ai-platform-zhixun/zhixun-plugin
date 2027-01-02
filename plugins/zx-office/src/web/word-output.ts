export function outputRoute(path:string){
  return path==='/word/pdf'||path==='/word/material'
}

export function outputName(name:string,ext:string){
  const base=name.split(/[\\/]/).pop()?.replace(/\.(docx|xlsx|pptx)$/i,'').replace(/[<>:"|?*\x00-\x1f]/g,'_').trim().slice(0,140)
  return (base||'文档')+'.'+ext
}

export function pageRule(index:number,width:number,height:number){
  if(!Number.isSafeInteger(index)||index<0||![width,height].every(n=>Number.isFinite(n)&&n>=30&&n<=4096))
    throw Error('页面尺寸超出导出范围。')
  return '@page zx'+index+'{size:'+width+'px '+height+'px;margin:0} .zx-sheet-'+index+'{page:zx'+index+'}'
}

export function materialChoices(rows:{key:string;areaId?:string;name:string;version?:number;bytes?:number}[],current:string,kind:'docs'|'sheets'|'slides'='docs'){
  const extensions=kind==='docs'?/\.docx$/i:kind==='slides'?/\.(docx|pptx)$/i:/\.xlsx$/i
  return rows.flatMap(({key,areaId,name,version,bytes})=>
    key!==current&&areaId&&version&&Number.isSafeInteger(version)&&version>0&&bytes&&bytes>0&&bytes<=4194304&&
    /^[^/\\\x00-\x1f]+$/.test(name)&&extensions.test(name)?[{id:areaId,name,version}]:[])
}
