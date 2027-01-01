import {xml,type Topic,type Direction} from './mind-map.ts'

export function freeMindText(root:Topic){
  const node=(n:Topic):string=>'<node TEXT="'+xml(n.label)+'">'+(n.children??[]).map(node).join('')+'</node>'
  return '<?xml version="1.0" encoding="UTF-8"?>\n<map version="1.0.1">'+node(root)+'</map>'
}

export function xmindParts(root:Topic,direction:Direction,id:()=>string){
  const entries:Record<string,string>={}
  const topic=(n:Topic):object=>({id:id(),class:'topic',title:n.label,
    ...(n.children?.length?{children:{attached:n.children.map(topic)}}:{})})
  const sheetId=id()
  const structureClass=direction==='down'?'org.xmind.ui.tree.right':'org.xmind.ui.logic.right'
  entries['content.json']=JSON.stringify([{id:sheetId,class:'sheet',title:root.label,rootTopic:{...topic(root),structureClass}}])
  entries['metadata.json']=JSON.stringify({creator:{name:'智询'},activeSheetId:sheetId})
  entries['manifest.json']=JSON.stringify({'file-entries':{'content.json':{},'metadata.json':{}}})
  return entries
}
