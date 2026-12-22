import {catalog} from '../src/catalog.ts'

// Standalone editor tests have no desktop host. Read the same live profile on
// each home visit, independently of the renderer that opens the chosen file.
export async function installOfficeLookup(page,profile,url,hold=false){
  if(!await page.evaluate(()=>!!window.zxRecentFiles))await page.exposeFunction('zxRecentFiles',()=>catalog(profile))
  await page.evaluate(({url,hold})=>{
    window.officeUrl=url
    const gate=hold?new Promise(resolve=>{window.startOffice=resolve}):undefined
    window.fetch=async(_,init)=>{
      if(JSON.parse(init.body).op==='catalog')return Response.json({value:await window.zxRecentFiles()})
      await gate
      return Response.json({url:window.officeUrl})
    }
  },{url,hold})
}
