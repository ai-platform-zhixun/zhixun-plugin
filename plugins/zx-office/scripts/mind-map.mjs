import {resolve} from 'node:path'

const card=JSON.stringify(resolve(import.meta.dirname,'../src/mind-map-card.tsx').replaceAll('\\','/'))

export function withMindMap(source,replace){
  source=replace(source,"import { MindMapCard } from './MindMapCard'\nimport { insertPictureAtSelection } from '../editor/insert-picture'",
    'import { MindMapCard } from '+card)
  const start=source.indexOf('/** Widest a mind map picture')
  const end=source.indexOf('/** Cap on tool args',start)
  const begin=source.indexOf('                  onInsert={(svg, size) => {')
  const close=source.indexOf('\n                />',begin)
  if(start<0||end<=start||begin<=end||close<=begin)throw Error('Mind map integration changed')
  source=replace(source,source.slice(begin,close),`                  getEditor={()=>editorRef.current}
                  disabled={busy}
                  onChange={mindmap=>setChat(prev=>prev.map(item=>item.mindmap===entry.mindmap?{...item,mindmap}:item))}`)
  return replace(source,source.slice(start,end),'')
}
