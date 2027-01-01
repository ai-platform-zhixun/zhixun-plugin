import {fileURLToPath} from 'node:url'
const bridge=JSON.stringify(fileURLToPath(new URL('../src/skill-request.ts',import.meta.url)).replaceAll('\\','/'))
const hint=JSON.stringify(fileURLToPath(new URL('../src/skill-hint.tsx',import.meta.url)).replaceAll('\\','/'))
const guides=JSON.stringify(fileURLToPath(new URL('../src/skill-suggestions.ts',import.meta.url)).replaceAll('\\','/'))
const prefix='import {askOffice,type Catalog} from '+bridge+'\n'
export function withOfficeSkills(file,source,replace){
  const change=(a,b)=>{source=replace(source,a,b)}
  if(file.endsWith('/packages/ui/src/AiSkillsMenu.tsx')){
    change('  onAddFile,','  onAddFile, fileActions,')
    change('  readonly onAddFile?:','  readonly fileActions?: (close: () => void) => React.ReactNode\n  readonly onAddFile?:')
    change('              <div className="ai-plus-sep" />','              {fileActions?.(close)}\n              <div className="ai-plus-sep" />')
    change("  const showSkills = useCallback(() => {",`  const [settings,setSettings]=useState(false)
  const [hidden,setHidden]=useState<string[]>([])
  const [busy,setBusy]=useState(false)
  const [warning,setWarning]=useState('')
  const toggleVisible=async(name:string)=>{
    if(busy)return
    setBusy(true)
    try{
      const next=await askOffice<string[]>({toggle:name})
      setHidden(next)
      window.dispatchEvent(new Event('zx-office-skills-changed'))
      if(next.includes(name)&&selected.includes(name))onToggle(name)
    }catch{setWarning('未能保存，请重试。')}finally{setBusy(false)}
  }
  const showSkills = useCallback(() => {`)
    change(`    listSkills()
      .then((list) => setSkills(list))
      .catch(() => setSkills([]))`,`    setSettings(false)
    setWarning('')
    askOffice<Catalog>({}).then(({entries,hidden,unavailable})=>{
      setSkills(entries)
      setHidden(hidden)
      if(unavailable)setWarning('技能库连接失败，内置技能仍可用。')
    }).catch(()=>{setSkills([]);setWarning('无法读取技能，请重新打开菜单。')})`)
    change('    if (!q) return skills','    const visible=skills.filter(s=>settings||!hidden.includes(s.name))\n    if (!q) return visible')
    change('    return skills.filter(','    return visible.filter(')
    change('  }, [skills, query])','  }, [skills, query, settings, hidden])')
    change('                {shown && shown.length === 0 && (',`                {warning&&<div role="alert" className="ai-plus-empty">{warning}</div>}
                {settings&&<div className="ai-plus-empty">勾选在此助手显示的技能。安装和更新请前往「插件 · 技能」。</div>}
                {!skills&&<div className="ai-plus-empty">正在读取技能…</div>}
                {!warning && shown && shown.length === 0 && (`)
    change('{skills?.length ? strings.noMatch : strings.noSkills}',"{query.trim()?strings.noMatch:'当前助手没有可用技能'}")
    change('const on = selected.includes(s.name)','const on = settings?!hidden.includes(s.name):selected.includes(s.name)')
    change('onClick={() => onToggle(s.name)}','disabled={busy} onClick={() => settings?void toggleVisible(s.name):onToggle(s.name)}')
    change('                    setOpen(false)\n                    onManage()', "                    setSettings(!settings)\n                    setQuery('')")
    change('{strings.manage}',"{settings?'完成配置':'配置此助手的技能'}")
    change('<span className="ai-plus-skill-desc">{s.description}</span>',`<span className="ai-plus-skill-desc" style={{whiteSpace:'normal',overflowWrap:'anywhere'}}>{s.description}</span>
                        {guides.filter(g=>g.name===s.name&&s.description.startsWith('内置 · ')).map(g=>
                          <span key={g.name} className="ai-plus-skill-desc" style={{whiteSpace:'normal'}}>例如「{g.example}」</span>)}`)
    return 'import {guides} from '+guides+'\n'+prefix+source
  }
  if(/\/apps\/(docs|slides|sheets)\/src\/renderer\/ai\/(AiPanel|AiChatPanel)\.tsx$/.test(file)&&source.includes('<AiSkillChips lang={lang} names={attachedSkills}')){
    const kind=file.includes('/slides/')?'slides':file.includes('/docs/')?'docs':'sheets'
    const point='<AiSkillChips lang={lang} names={attachedSkills}'
    change(point,'<SkillHint kind="'+kind+'" selected={attachedSkills} />\n'+point)
    source='import {SkillHint} from '+hint+'\n'+source
  }
  if(!/\/apps\/(docs|slides|sheets)\/src\/renderer\/(ai\/AiPanel\.tsx|App\.tsx)$/.test(file)||!source.includes('const withSkillBodies ='))return source
  const api=file.includes('/slides/')?'slidesApi':file.includes('/docs/')?'desktop':'desktopApi'
  const start=source.indexOf('  const withSkillBodies = async (instruction: string, names: readonly string[]) => {')
  const end=source.indexOf('\n  }',start)
  if(start<0||end<0||!source.slice(start,end).includes('withAttachedSkills('))throw Error('Missing ephemeral skill boundary')
  change(source.slice(start,end+4),'  const withSkillBodies = (instruction:string,names:readonly string[]) => zxSkillAccess.prepare(instruction,names)')
  const kind=api==='desktop'?'docs':api==='desktopApi'?'sheets':'slides'
  const point="skill: composeSkills('"+(kind==='docs'?'docs+files+skills':kind+'+files')+"', '', ["
  change(point,"zxOffice:zxSkillAccess,zxEditor:'"+kind+"',\n      "+point)
  const ref=api==='desktopApi'?'  const agentLoopRef = useRef<AgentLoop':'  const loopRef = useRef<AgentLoop'
  change(ref,'  const [zxSkillAccess]=useState(()=>new OfficeSkillAccess())\n'+ref)
  if(api==='desktop')change('        createSkillsSkill(),','        zxSkillAccess,')
  else{
    const composition="skill: composeSkills('"+(api==='slidesApi'?'slides':'sheets')+"+files', '', ["
    change(composition,composition+'\n        zxSkillAccess,')
  }
  source='import {OfficeSkillAccess} from '+bridge.replace('skill-request.ts','skill-access.ts')+'\n'+source
  const notice="'所选技能无法加载，请重新选择后发送。'"
  if(api==='desktop'){
    change('const prompt=await withSkillBodies(instruction,sentSkills)',`const prompt=await withSkillBodies(instruction,sentSkills).catch(()=>null)
        if(prompt===null){
          patchLastAssistant({text:${notice},streaming:false})
          if(zxUnified)zxEnd(${notice},true)
          setBusy(false)
          return
        }`)
  }else if(api==='slidesApi'){
    change('let modelInstruction = await withSkillBodies(instruction, sentSkills)',`zxProgress.phase=sentSkills.length?'读取所选技能':'匹配本次任务所需的技能'
        let modelInstruction = await withSkillBodies(instruction, sentSkills).catch(()=>null)
        zxProgress.phase='理解需求'
        if(modelInstruction===null){
          patchLastAssistant({error:${notice},streaming:false})
          runStartingRef.current=false
          setBusy(false)
          return
        }`)
  }else{
    const start=source.indexOf('    void collectImageAttachments(sentAttachments)')
    const end=source.indexOf('\n  }',start)
    if(start<0||end<0)throw Error('Missing Excel skill boundary')
    change(source.slice(start,end),`    void Promise.all([collectImageAttachments(sentAttachments).catch(()=>[]),withSkillBodies(instruction,sentSkills)])
      .then(([images,prompt])=>{
        runStartingRef.current=false
        loop.run(prompt,images)
      },()=>{
        runStartingRef.current=false
        setAiRunScope(null)
        setAiBusy(false)
        setMessage(${notice})
        patchLastAssistant(entry=>({...entry,text:${notice},isError:true,streaming:false}))
      })`)
  }
  return prefix+source
}
