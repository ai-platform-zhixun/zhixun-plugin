import {mkdir,appendFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

// Only used for the synthetic desktop acceptance. Capture the actual editor, never a staged deck.
export async function observeCanvas(page,bar,composer,target){
  const directory=target+'.canvas'
  await mkdir(directory,{recursive:true})
  const log=join(directory,'trace.jsonl')
  const start=Date.now()
  const elapsed=()=>Date.now()-start
  let serial=0,last='',lastCapture=-Infinity
  await page.exposeFunction('zxKeepPage',async (i,spec)=>{
    if(Number.isInteger(i)&&i>0&&i<=60&&typeof spec==='string'&&spec.length<500000)
      await writeFile(join(directory,'spec-'+i+'.json'),spec)
  })
  await composer.evaluate((el)=>{
    const api=window.slidesApi
    const generate=api.localGeneratePage.bind(api)
    const land=api.landGeneratedPages.bind(api)
    const trace=window.zxCanvasTrace={landings:[],attempts:0}
    const timing=trace.timing={}
    trace.reviews=[]
    el.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!timing.send)timing.send=Date.now()
    },true)
    window.addEventListener('zx-fact-review',e=>trace.reviews.push({at:Date.now(),...e.detail}))
    let pending=false
    const observer=new MutationObserver(()=>{
      if(!timing.send||pending)return
      pending=true
      requestAnimationFrame(()=>{
        pending=false
        for(const [key,selector] of Object.entries({input:'[data-testid="outline-preview"]',title:'[data-testid="outline-preview"]:not([data-count="0"])',draft:'[data-testid="page-draft"]'})){
          if(timing[key]!=null)continue
          const box=document.querySelector(selector)?.getBoundingClientRect()
          if(box?.width&&box?.height&&box.top<innerHeight&&box.bottom>0)timing[key]=Date.now()-timing.send
        }
        if(timing.draft!=null)observer.disconnect()
      })
    })
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-count']})
    const byMarker=new Map()
    api.localGeneratePage=async request=>{
      const res=await generate(request)
      if(res.ok&&res.marker&&!request.zxTemplate){
        const n=++trace.attempts
        byMarker.set(res.marker,n)
        await window.zxKeepPage(n,request.specJson).catch(()=>{})
      }
      return res
    }
    api.landGeneratedPages=async(...args)=>{
      const res=await land(...args)
      if(res.slides)trace.landings.push({at:Date.now(),count:res.slides.length,spec:byMarker.get(args[0][0])})
      return res
    }
  })
  return async function capture(force=false){
    try{
      const state=await composer.evaluate(()=>{
        const stage=document.querySelector('.stage-scale')
        const draft=document.querySelector('[data-testid="page-draft"]')
        const rect=draft?.getBoundingClientRect()
        const visible=!!(rect?.width&&rect.height&&rect.bottom>0&&rect.top<innerHeight)
        const content=draft||stage
        const trace=window.zxCanvasTrace
        const plan=document.querySelector('[data-testid="outline-preview"]')
        return {timing:trace.timing,reviews:trace.reviews,landings:trace.landings,
          outline:!!plan,titles:Number(plan?.dataset.count??0),reviewing:plan?.dataset.review==='true',landed:trace.landings.length,landing:trace.landings.at(-1),draft:visible,
          nodes:content?.querySelectorAll('*').length??0,chars:content?.textContent?.length??0,
          progress:document.querySelector('.zx-slide-activity')?.innerText.slice(0,42)}
      })
      const key=[state.outline,state.titles,state.reviewing,state.reviews.length,state.landed,state.draft,state.nodes,state.chars].join('/')
      const ms=elapsed()
      if(!force&&key===last&&ms-lastCapture<30000)return
      const rect=await bar.boundingBox({timeout:1500})
      if(!rect)return
      const frame=String(++serial).padStart(5,'0')+'.png'
      await page.screenshot({clip:rect,path:join(directory,frame),scale:'css',timeout:3000})
      await appendFile(log,JSON.stringify({frame,ms,...state})+'\n')
      if(key!==last)console.log('Canvas',frame,ms,state.landed,state.draft?'draft':'editor',state.nodes,state.chars)
      last=key
      lastCapture=ms
    }catch(error){console.warn('Canvas capture skipped',String(error).slice(0,120))}
  }
}
