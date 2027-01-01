import {randomUUID} from 'node:crypto'
import {checkedTree,layout,svgText,type Direction} from './mind-map.ts'

import {freeMindText,xmindParts} from './map-text.ts'

type MapRequest={tree:unknown;format:string;direction:Direction;png?:Uint8Array}
type Archive={file:(path:string,content:string)=>unknown;generateAsync:(options:{type:'nodebuffer'})=>Promise<Buffer>}

export async function mapFile(input:MapRequest,zip:()=>Archive) {
  const root=checkedTree(input.tree)
  const title=root.label.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')
  const format=input.format
  const result=(name:string,bytes:Buffer)=>({name,bytes,format,filename:'思维导图-'+title+'.'+format})
  switch(format){
    case 'mm': {
      return result('FreeMind 导图',Buffer.from(freeMindText(root)))
    }
    case 'xmind': {
      const id=()=>randomUUID().replaceAll('-','')
      const archive=zip()
      for(const [path,text] of Object.entries(xmindParts(root,input.direction,id)))archive.file(path,text)
      return result('XMind 导图',await archive.generateAsync({type:'nodebuffer'}))
    }
    case 'svg':
      return result('SVG 矢量图',Buffer.from(svgText(layout(root,input.direction==='down'?'down':'right'))))
    case 'png': {
      const data=input.png
      if(!(data instanceof Uint8Array)||data.length>32*1024*1024||Buffer.from(data.subarray(0,8)).toString('hex')!=='89504e470d0a1a0a')
        throw Error('图片无效或过大，请改用 SVG。')
      return result('PNG 图片',Buffer.from(data))
    }
    default:throw Error('不支持的导图格式。')
  }
}
