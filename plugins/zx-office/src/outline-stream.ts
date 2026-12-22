export type Preview={title:string,count?:number,topics:string[],titles:string[],reviewing:boolean}
export function beginOutline(input:string,count?:number):Preview{
  const title=input.match(/《([^》\n]{1,90})》|(?:题目|主题|标题)\s*[:：]\s*([^\n。]{1,70})/)
  const topics=input.split(/\r?\n/).map(line=>line.match(/^\s*([^：:\n]{1,20})[：:]\s*(?=.*\d)/)?.[1]?.trim())
    .filter((s):s is string=>!!s&&!/要求|指令|提示|密码|格式|标题|主题/.test(s))
  return {title:title?.[1]||title?.[2]||'演示文稿',topics,count,titles:[],reviewing:false}
}

// Only publish finished JSON strings from the pages array. Never show raw model output.
export function streamedTitles(text:string,count:number){
  const start=text.match(/"pages"\s*:\s*\[/)
  if(!start)return []
  const titles:string[]=[]
  for(const m of text.slice(start.index).matchAll(/"title"\s*:\s*("(?:\\.|[^"\\])*")/g)){
    try{
      const title=JSON.parse(m[1]).trim()
      if(!title)break
      titles.push(title)
      if(titles.length>=count)break
    }catch{break}
  }
  return titles
}
