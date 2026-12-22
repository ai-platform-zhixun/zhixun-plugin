import {requireKw} from '../scripts/dev-paths.mjs'

// A one-slide presentation with a notes relationship, no corporate template or images.
export function presentation(extra=0){
  const {zipSync,strToU8}=requireKw('fflate')
  const ns='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const drawing='http://schemas.openxmlformats.org/drawingml/2006/main'
  const p='http://schemas.openxmlformats.org/presentationml/2006/main'
  const rel=(type,path)=>strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'/'+type+'" Target="'+path+'"/></Relationships>')
  const slide=(tag,text)=>strToU8('<p:'+tag+' xmlns:p="'+p+'" xmlns:a="'+drawing+'"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>'+text+'</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:'+tag+'>')
  return Buffer.from(zipSync({
    '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>'),
    '_rels/.rels':rel('officeDocument','ppt/presentation.xml'),
    'ppt/presentation.xml':strToU8('<p:presentation xmlns:p="'+p+'" xmlns:r="'+ns+'"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>'),
    'ppt/_rels/presentation.xml.rels':rel('slide','slides/slide1.xml'),
    'ppt/slides/slide1.xml':slide('sld','LocalSlideTitle'+'x'.repeat(extra)),
    'ppt/slides/_rels/slide1.xml.rels':rel('notesSlide','../notesSlides/notesSlide1.xml'),
    'ppt/notesSlides/notesSlide1.xml':slide('notes','LocalSlideNote')
  }))
}
