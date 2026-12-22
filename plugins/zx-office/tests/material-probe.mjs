// Synthetic data only, shared by the two isolated host fixtures.
export function materialProbe({system,messages,tools}){
  const text=messages.findLast(message=>message.role==='user')?.content.map(part=>part.text).join(' ')||''
  const context=JSON.stringify({system,messages})
  const correction=text.includes('引用与附件原文或位置不一致')&&context.includes('MaterialProbe')
  if(!text.includes('MaterialProbe')&&!correction)return
  const valid=context.includes('LocalFactA')&&context.includes('LocalFactB')&&!context.includes('WebAcceptance')
    &&!context.includes('RemovedFact')&&!tools?.length
  console.log('material probe',correction?'correction':'initial',valid?'accepted':'rejected')
  return valid?'材料1第2行“LocalFactA”\n材料2第1段“LocalFactB”\n材料2第1段“'+(correction?'WrongAgain':'WrongCitation')+'”':'ScopeRejected'
}

// Ask the actual PPT agent for both pages of the TXT, DOCX and presentation, never a write tool.
export function slideProbe({system,messages,tools}){
  const prompt=messages.findLast(item=>item.role==='user')?.content.map(part=>part.text).join(' ')||''
  if(!prompt.includes('SlideSourceCheck'))return
  const context=JSON.stringify({system,messages})
  const reply=text=>[{type:'text-delta',index:0,text},{type:'finish',reason:{kind:'stop'}}]
  const forbidden=['RemovedFact','local-slide:','PendingFact']
  if(forbidden.some(value=>context.includes(value)))return reply('SlideSourceLeak')
  const facts=['LocalFactA','LocalPageTwo','LocalFactB','LocalSlideTitle']
  if(prompt.includes('AfterReset')){
    return reply(facts.every(value=>!context.includes(value))&&!context.includes('cowriting-draft-')?
      'NoSlideSources':'StaleSlideSources')
  }
  const index=facts.findIndex(value=>!context.includes(value))
  const turns=messages.filter(item=>item.role==='tool').length
  console.log('PPT source probe',index,turns)
  if(index===-1&&turns===4&&context.includes('LocalSlideNote')&&context.includes('### Notes'))return reply('ThreeSlideSourcesVerified')
  if(index<0||index!==turns||!tools?.some(tool=>tool.name==='read_attachment'))return reply('SlideReadFailed')
  const args=[{index:0},{index:0,offset:24000},{index:1},{index:2}][index]
  return [
    {type:'block-end',index:0,block:{type:'tool-call',name:'read_attachment',id:crypto.randomUUID(),arguments:JSON.stringify(args)}},
    {type:'finish',reason:{kind:'tool-calls'}}
  ]
}
