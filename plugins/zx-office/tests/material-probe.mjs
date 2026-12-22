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
