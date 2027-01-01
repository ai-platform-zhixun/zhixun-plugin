import {quarterlyRequest} from './quarterly-report.ts'
import type {OfficeConfig,SkillRegistry} from './office-skills.ts'
import {skillRequest} from './office-route.ts'
import { WordSessions, type WordHost, type OfficeModelCatalog } from './word-sessions.ts'
import { conversationHistory } from './conversation-history.ts'
import { delivery, type DeliveryHost } from './word-delivery.ts'
import { startModelBridge, type ModelHost } from './model.ts'
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { mkdir, access, writeFile, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import {catalog} from './catalog.ts'
import {renderAttachment,type PreviewEngine} from './attachment-render.ts'
import {previewParts} from './read-only.ts'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import {OfficeModeConfigError, resolveOfficeMode} from './runtime-mode.ts'

const RUNTIME = join(import.meta.dirname,'engine')
declare const OFFICE_VERSION: string
export const name = 'zx-office'
export const inject = ['connection']
type Host = ModelHost & WordHost & DeliveryHost & {
  get(service:'modelController'):{catalog():Promise<OfficeModelCatalog>}|undefined
  get(service:'officeKit'):PreviewEngine|undefined
  get(service:'skills'):SkillRegistry|undefined
  get(service: 'connection'): { fetch: { register(route: {
    path: string; methods: ['POST']; requestBody: 'buffered'; fetch(request: Request): Promise<Response>
  }): () => Promise<void> } }
  effect(start: () => () => Promise<void>, label: string): void
  logger: { warn(text: string): void }
}
async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const address = socket.address()
  await new Promise<void>(resolve => socket.close(() => resolve()))
  if (!address || typeof address === 'string') throw Error('未能分配本地端口')
  return address.port
}
export class OfficeService {
  private child: ChildProcess | undefined
  private pending: Promise<string> | undefined
  private closed = false
  private origin?: string
  constructor(private readonly profile: string, private readonly host?:ModelHost, private readonly words?:WordSessions,
    private readonly electron?:string) {}
  start(origin: string) {
    if (this.closed || (origin !== 'dsh-app://app' && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))) throw Error('仅支持本机预览')
    if (this.pending && this.origin !== origin) throw Error('请从原智询窗口打开')
    this.origin = origin
    return this.pending ??= this.launch(origin).catch(err => {
      this.child?.kill()
      this.pending = undefined
      throw err
    })
  }
  private async launch(origin: string) {
    const embedded=!this.electron && process.env.DSH_OFFICE_ENGINE==='1'
    const executable=embedded?process.execPath:this.electron
    if(!executable)throw Error('请使用支持文档工作台的智询桌面版。')
    await Promise.all([access(executable), access(join(RUNTIME,'shell/out/main/index.js')),
      access(join(RUNTIME,'docs/out/renderer/index.html')), mkdir(this.profile, { recursive: true })])
    const settings = join(this.profile,'app-settings.json')
    const options = await readFile(settings,'utf8').then(text => JSON.parse(text), err => {
      if (err.code === 'ENOENT') return {}
      throw err
    })
    await writeFile(settings, JSON.stringify({ ...options, onboardingSeen: true, mcpEnabled: false,
      mcpBackground: false, autoUpdateCheck: false, autoSaveDefault: false }))
    const port = await freePort()
    const token = randomBytes(32).toString('hex')
    const url = new URL('http://127.0.0.1:' + port + '/docs/')
    url.searchParams.set('zxHost', origin)
    url.searchParams.set('new','1')
    if(this.host)url.searchParams.set('zxSessions','1')
    if(this.host&&process.env.ZX_WORD_EVIDENCE==='1')url.searchParams.set('zxEvidence','1')
    url.searchParams.set('token',token)
    const env: NodeJS.ProcessEnv = {}
    for (const [key,value] of Object.entries(process.env)) {
      if (/^(systemroot|windir|temp|tmp|appdata|localappdata|programfiles(\(x86\))?|programdata|userprofile|homedrive|homepath|path|comspec|username|systemdrive|pathext|processor_architecture|number_of_processors)$/i.test(key)) env[key] = value
    }
    const fonts=process.env.DSH_OFFICE_FONT_DIR
    if(fonts)env.DSH_OFFICE_FONT_DIR=fonts
    const bridge = await startModelBridge(this.host,this.words)
    if(this.closed){bridge.close();throw Error('预览已退出')}
    const runtimeRoot=this.electron?join(process.env.ZX_TEST_DESKTOP_MANIFEST ?? process.execPath,'..','.desktop-build/targets/win-x64'):join(process.execPath,'..','resources')
    env.ZX_OFFICE_PYTHON=process.env.ZX_OFFICE_PYTHON ?? join(runtimeRoot,'runtime','primary-runtime','dependencies','python','python.exe')
    Object.assign(env, { ZX_WORD_EVIDENCE:url.searchParams.get('zxEvidence')??'0', ZX_OFFICE_VERSION:OFFICE_VERSION, GENOFFICE_USER_DATA: this.profile, GENOFFICE_LANG: 'zh-CN',
      GENOFFICE_NO_SPARE_VIEW: '1', GENOFFICE_WEB_TOKEN: token, ZX_PARENT_ORIGIN: origin, ZX_DESKTOP_PICKER:'1',
      ZX_MODEL_PORT:String(bridge.port), ZX_MODEL_SECRET:bridge.secret, ZX_OWNER_PID: String(process.pid), ZX_ALLOW_MCP: '0', ZX_UNIFIED_WORD:this.host?'1':'0' })
    if(this.electron && process.env.ZX_TEST_DESKTOP_MANIFEST)env.ZX_TEST_DESKTOP_MANIFEST=process.env.ZX_TEST_DESKTOP_MANIFEST
    let child: ChildProcess
    try { child = this.child = spawn(executable, [embedded?'--zhixun-office-engine':join(RUNTIME,'shell'), '--web-server','--web-only',
      '--web-host','127.0.0.1','--web-port',String(port)], { env, cwd: this.profile, windowsHide: true, stdio: ['ignore','pipe','pipe'] })
    } catch(err) {bridge.close();throw err}
    child.once('close',()=>bridge.close())
    let error = ''
    child.stdout?.resume()
    child.stderr?.on('data', data => { error = (error + String(data)).replaceAll(token,'[redacted]').replaceAll(bridge.secret,'[redacted]').slice(-900) })
    child.on('error', err => { error = err.message })
    child.once('exit', () => { if (this.child === child) { this.child = undefined; this.pending = undefined } })
    for (let i = 0; i < 100; i++) {
      if (this.closed || this.child !== child || !child.pid) throw Error('Word 启动失败。' + error)
      try {
        const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(700) })
        await response.body?.cancel()
        if (response.status === 302 && response.headers.get('set-cookie')?.includes(token)) return url.href
      } catch { /* The engine is still binding its loopback listener. */ }
      await sleep(200)
    }
    throw Error('Word 启动超时。' + error)
  }
  close() { this.closed = true; this.child?.kill() }
}
export function apply(ctx: Host,config:OfficeConfig={}) {
  let mode
  try { mode=resolveOfficeMode(process.env,process.platform) }
  catch(error) {
    if(!(error instanceof OfficeModeConfigError))throw error
    ctx.logger.warn('文档工作台未启用：'+error.message)
    return
  }
  if(mode==='linux-web'||mode==='windows-web'){
    ctx.logger.warn('Web 服务请安装文档工作台 Web 插件，桌面入口已禁用。')
    return
  }
  const profile=join(process.env.DSH_HOME || join(homedir(),'.dsh'),name,'word-preview')
  mkdirSync(profile,{recursive:true})
  const models=ctx.get('modelController')
  const words=new WordSessions(ctx,join(profile,'word-links.sqlite'),models?.catalog?()=>models.catalog():undefined)
  const documents=join(profile,'..','workspace')
  const service=new OfficeService(profile,ctx,words,process.env.DSH_OFFICE_ELECTRON)
  const lifetime=new AbortController()
  const captures=new Set<Promise<unknown>>()
  ctx.on('session/event',(session,event)=>{
    if(event.type!=='deliverables/presented')return
    const record=event as unknown as {seq:number;data:{files:{path:string}[]}}
    record.data.files.forEach((file,index)=>{
      if(!/\.(docx|xlsx|pptx|md|markdown)$/i.test(file.path))return
      const task=delivery(ctx,profile,{op:'capture',session:session.id,seq:record.seq,index},lifetime.signal)
        .catch(()=>ctx.logger.warn('未能保留办公文件交付版。'))
      captures.add(task)
      void task.finally(()=>captures.delete(task))
    })
  })
  ctx.effect(() => {
    const unregister = ctx.get('connection').fetch.register({
      path: '/api/zx-office', methods: ['POST'], requestBody: 'buffered',
      async fetch(request) {
        const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control':'no-store' } })
        if (request.headers.get('content-type') !== 'application/json') return reply({ error:'格式错误' },415)
        try {
          const input = await request.json()
          const { origin,op } = input
          const source = request.headers.get('origin')
          if (typeof origin !== 'string' || (source && source !== origin)) return reply({ error:'请从智询预览打开' },403)
          if(op){
            // Desktop validates Origin, removes it and supplies the authenticated host cookie.
            const desktop=origin==='dsh-app://app'&&request.headers.has('cookie')
            const local=source===origin&&/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)
            if(!desktop&&!local)return reply({error:'来源不可用。'},403)
            const signal=AbortSignal.any([request.signal,lifetime.signal])
            try{
              if(op==='quarterlyTemplate'||op==='quarterlyBlank'||op==='quarterlyOpen'){
                if(!desktop)return reply({error:'请从桌面工作台打开。'},403)
                return reply({value:await quarterlyRequest(profile,input)})
              }
              if(op==='catalog')return reply({value:catalog(profile)})
              if(['historyIds','historyOpen','historySearch'].includes(op)){
                return reply({value:await conversationHistory(profile,ctx,words,input,signal)})
              }
              if(op==='renderAttachment')return reply({value:await renderAttachment(ctx.get('officeKit'),input,signal)})
              if(op==='readOnly')return reply({value:await previewParts(profile,input.file,(await import('yauzl')).default)})
              if(['officeSkills','officeDiscover','officeRoute'].includes(op)){
                return reply({value:await skillRequest(ctx,config,ctx.get('skills'),input,signal)})
              }
              if(op==='documentWorkspace'){
                await mkdir(documents,{recursive:true})
                const space=await ctx.get('workspaceRegistry').create(documents,'文档工作区')
                return reply({value:space.id})
              }
              if(op==='documentSessions')return reply({value:await words.forDocument(input.doc,signal)})
              if(op==='start'&&!input.session){
                const owner=await ctx.get('workspaceRegistry').resolveByPath(documents).catch(error=>{
                  if(error.code==='ENOENT')return undefined
                  throw error
                })
                if(!owner||owner.id!==input.workspace)throw Error('文档会话归属已变化，请重新加载。')
              }
              if(['inspect','delivery','original'].includes(op)){
                words.assertMember(input.workspace,input.session)
                const value=await delivery(ctx,profile,input,signal)
                words.assertMember(input.workspace,input.session)
                return reply({value})
              }
              if(op==='source'){
                words.assertMember(input.workspace,input.session)
                const file=await delivery(ctx,profile,input,signal)
                if(!file||typeof file!=='object'||!('path' in file)||file.path!==input.path)return reply({error:'工作副本已变化。'},409)
                words.link(input.workspace,input.doc,input.session)
                return reply({value:true})
              }
              return reply({value:await words.request(input,signal)})
            }catch(error){
              const message=error instanceof Error && /^[\u4e00-\u9fa5]/u.test(error.message)?error.message:'智询会话暂不可用，请重试。'
              return reply({error:message},409)
            }
          }
          return reply({ url: await service.start(origin) })
        } catch (err) {
          ctx.logger.warn(err instanceof Error ? err.message : 'Word 启动失败')
          return reply({ error:'文档编辑器未能启动，请确认本机预览运行环境完整。' },503)
        }
      }
    })
    return async () => { lifetime.abort(); service.close(); words.close(); await unregister(); await Promise.allSettled(captures) }
  }, '文档工作台')
}
