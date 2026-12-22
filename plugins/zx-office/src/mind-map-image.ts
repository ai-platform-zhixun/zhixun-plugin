import type {Editor} from '@tiptap/core'
import {printMaps,svgText,type Diagram,type Direction,type Topic} from './mind-map'

export async function raster(d:Diagram):Promise<Blob>{
  const url=URL.createObjectURL(new Blob([svgText(d)],{type:'image/svg+xml;charset=utf-8'}))
  try{
    const image=new Image()
    image.src=url
    await image.decode()
    const canvas=document.createElement('canvas')
    const scale=Math.min(3,Math.sqrt(20000000/(d.width*d.height)),16000/Math.max(d.width,d.height))
    if(scale<1)throw Error('导图太大，请保存 SVG 矢量图。')
    canvas.width=Math.ceil(d.width*scale)
    canvas.height=Math.ceil(d.height*scale)
    const ctx=canvas.getContext('2d')
    if(!ctx)throw Error('无法绘制导图。')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    return await new Promise<Blob>((accept,reject)=>canvas.toBlob(blob=>blob?accept(blob):reject(Error('生成图片失败。')),'image/png'))
  }finally{URL.revokeObjectURL(url)}
}

export async function insertMap(getEditor:()=>Editor,tree:Topic,direction:Direction){
  const editor=getEditor()
  if(!editor||editor.isDestroyed||!editor.isEditable)throw Error('请先打开可编辑的文档。')
  const {doc,selection}=editor.state
  const el=editor.view.dom
  const style=getComputedStyle(el)
  const body=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)
  const cell=editor.isActive('docTableCell')||editor.isActive('docTableHeader')
  const cellEl=cell?editor.view.domAtPos(selection.from).node:null
  const target=(cellEl instanceof Element?cellEl:cellEl?.parentElement)?.closest('td,th')
  const width=Math.floor(Math.min(560,body||556,cell?(target?.clientWidth??0)-28:Infinity))
  if(width<300)throw Error('当前位置太窄，请将光标移到正文再插入。')
  const pages=printMaps(tree,direction,width)
  const content=[]
  for(const page of pages){
    const blob=await raster(page)
    const dataUrl=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(String(reader.result))
      reader.onerror=()=>reject(Error('读取导图失败。'))
      reader.readAsDataURL(blob)
    })
    const widthPx=page.width,heightPx=page.height
    content.push(cell?{type:'docInlineImage',attrs:{dataUrl,widthPx,heightPx}}:{
      type:'docProtected',attrs:{docxIndex:null,blockType:'image',label:'思维导图',
        imageDataUrl:dataUrl,imageWidthPx:widthPx,imageHeightPx:heightPx,
        genImage:{base64:dataUrl.split(',')[1],mime:'image/png',widthPx,heightPx}}
    })
  }
  if(editor!==getEditor()||editor.isDestroyed||!editor.isEditable||editor.state.doc!==doc||!editor.state.selection.eq(selection))
    throw Error('文档或选区已变化，请重新选择插入位置。')
  // A single transaction keeps the image order stable and lets Undo remove all parts.
  if(!editor.chain().focus().insertContent(content).run())throw Error('无法在此位置插入，请选择正文。')
  return pages.length
}
