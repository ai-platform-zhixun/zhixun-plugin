export const limits={files:12,bytes:4*1024*1024,xml:2_000_000,chars:120_000,paragraphs:6000,total:480_000} as const

export class MaterialError extends Error {}

export function checkFiles(files:{name:string;sizeBytes?:number}[],kind:'word'|'slides'='word'){
  if(files.length>limits.files)throw new MaterialError('一次最多选择 12 份，请减少后重试。')
  for(const {name,sizeBytes} of files){
    if(kind==='slides'&&!/\.(docx|pptx|txt|md|markdown|csv|tsv|json)$/i.test(name))
      throw new MaterialError('请添加 DOCX、PPTX 或 UTF-8 文本（TXT、Markdown、CSV、TSV、JSON）。')
    if(kind==='word'&&!/\.(docx|txt)$/i.test(name))throw new MaterialError('请添加简单 DOCX 或 UTF-8 TXT。')
    if(!sizeBytes)throw new MaterialError(name+' 为空，未添加。')
    if(!Number.isSafeInteger(sizeBytes)||sizeBytes<0||sizeBytes>limits.bytes)
      throw new MaterialError(name+' 超过 4 MiB，请导出相关正文为 TXT 或分章添加。')
  }
}

export function checkText(chars:number,paragraphs:number){
  if(chars>limits.chars||paragraphs>limits.paragraphs)
    throw new MaterialError('单份正文限 12 万字符、6000 段，请按章节拆分。')
}

export function checkTotal(chars:number){
  if(chars>limits.total)throw new MaterialError('附件正文合计超过 48 万字符，请移除无关文件或按章提供。')
}

// Validate a whole addition before binding anything. Restored cards lack cached lengths.
export async function addSources<T extends {digest:string;chars?:number},F>(
  previous:T[],files:F[],load:(f:F)=>Promise<T>,measure:(s:T)=>Promise<number>
){
  const next=previous.slice()
  let chars=0
  for(const source of previous)chars+=source.chars??await measure(source)
  for(const file of files){
    const source=await load(file)
    if(next.some(s=>s.digest===source.digest))continue
    if(next.length>=limits.files)throw new MaterialError('当前文档最多添加 12 份，请先移除不需要的附件。')
    chars+=source.chars??await measure(source)
    checkTotal(chars)
    next.push(source)
  }
  return next
}
