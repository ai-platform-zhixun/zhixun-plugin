const families=[
  {id:'hei',name:'HarmonyOS Sans SC',aliases:[],license:'LICENSE.txt',
    files:['HarmonyOS_Sans_SC_Regular.ttf','HarmonyOS_Sans_SC_Bold.ttf']},
  {id:'song',name:'思源宋体',aliases:['Source Han Serif SC'],license:'SourceHanSerifSC-LICENSE.txt',
    files:['SourceHanSerifSC-Regular.otf']},
  {id:'kai',name:'霞鹜文楷 GB',aliases:['LXGW WenKai GB'],license:'LXGWWenKaiGB-OFL.txt',
    files:['LXGWWenKaiGB-Regular.ttf']},
  {id:'fang',name:'不寐仿宋 Book',aliases:['Insomnia FangSong Book','Insomnia FangSong','不寐仿宋'],license:'InsomniaFangSong-LICENSE.txt',
    files:['ZXDocumentFangSong-Web.woff']},
]
const url=(file:string)=>'/__office-fonts/'+file
const assets=new Map(families.flatMap(face=>face.files.map(file=>[url(file),file] as const)))
const normalize=(name:string)=>name.normalize('NFKC').trim().toLowerCase()
const cjk=new Set(families.flatMap(face=>[face.name,...face.aliases]).map(normalize))

export function fontAsset(path:string){
  return assets.get(path)
}

export function fontStyle(exists:(file:string)=>boolean){
  const active=families.filter(face=>exists(face.license)&&face.files.every(exists))
  if(!active.length)return ''
  const rules=active.flatMap(face=>face.files.flatMap((file,index)=>{
    const names=[face.name,...face.aliases]
    const local=face.id==='hei'?[face.name+(index?' Bold':' Regular')]:names
    const sources=local.map(name=>'local("'+name+'")').join(',')
    return names.map(name=>
      `@font-face{font-family:"${name}";font-weight:${index?700:400};font-display:swap;src:${sources},url("${url(file)}")}`)
  }))
  return `<style id="zx-office-fonts" data-faces="${active.map(face=>face.id).join(' ')}">${rules.join('')}</style>`
}

export function editorFonts(system:readonly string[]|null,faces:string){
  const names=system??[]
  if(!faces)return names
  const installed=new Set(names.map(normalize))
  const active=faces.split(' ')
  const extra=families.filter(face=>active.includes(face.id)&&
    ![face.name,...face.aliases].some(name=>installed.has(normalize(name))))
  return [...extra.map(face=>face.name),...names]
}

export function isOfficeCjkFont(name:string){
  return cjk.has(normalize(name))||/^HarmonyOS Sans SC (Regular|Bold)$/i.test(name)
}

// Only the display chain changes. Never replace the document's declared font.
export function officeFallback(name:string,faces:string){
  if(!faces)return
  const key=normalize(name).replace(/[\s_-]/gu,'')
  if(/繁|繁體|(?:tc|hk|jp|kr)$/.test(key))return
  const active=faces.split(' ')
  if(/仿宋|fangsong/.test(key))return active.includes('fang')?['FangSong','STFangsong','不寐仿宋 Book']:undefined
  if(/楷体|楷简|kaiti|fzkai|stkai/.test(key))return active.includes('kai')?['KaiTi','STKaiti','Kaiti SC','霞鹜文楷 GB']:undefined
  if(/宋体|标宋|中宋|宋简|simsun|songti|stzhongsong/.test(key)&&active.includes('song'))return ['SimSun','STSong','Songti SC','思源宋体']
  if(/^(黑体|simhei)$/.test(key)&&active.includes('hei'))return ['SimHei','Microsoft YaHei','HarmonyOS Sans SC']
}
