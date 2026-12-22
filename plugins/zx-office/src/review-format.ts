type FormatMark = {type:{name:string};attrs:Record<string,unknown>}

// Only compare explicitly recorded properties. An inherited font or size
// cannot be inferred from an absent run attribute.
export function formatSummary(marks:readonly FormatMark[]){
  const revision=marks.find(m=>m.type.name==='rprChange')
  if(!revision)return ''
  // Word stores the previous default style as an empty w:rPr.
  const old=(revision.attrs.old??{}) as Record<string,unknown>
  const next=marks.find(m=>m.type.name==='docTextStyle')?.attrs
  const changes:string[]=[]
  for(const [key,label] of [['bold','加粗'],['italic','斜体'],['underline','下划线']]){
    const enabled=marks.some(m=>m.type.name===key)
    // The DOCX parser records enabled flags only, exactly as reject-revision reads them.
    if(enabled!==Boolean(old[key]))changes.push(enabled?label:'取消'+label)
  }
  const before=old.font??old.eastAsiaFont??old.fontAscii
  const after=next?.font??next?.eastAsiaFont??next?.fontAscii
  if(typeof before==='string'&&typeof after==='string'&&before&&after&&before!==after)
    changes.push(before+' → '+after)
  const a=old.sizeHalfPoints,b=next?.sizeHalfPoints
  if(typeof a==='number'&&typeof b==='number'&&a>0&&b>0&&a!==b)
    changes.push(a/2+' → '+b/2+' 磅')
  return changes.join('、')
}
