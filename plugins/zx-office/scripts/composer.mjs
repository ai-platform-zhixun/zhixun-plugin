import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

// Isolated editor frames need their own desktop tokens and icon symbols.
const client = new URL('../third-party/dsh/client/',import.meta.url)
const picker = JSON.stringify(fileURLToPath(new URL('../src/model-picker.tsx',import.meta.url)).replaceAll('\\','/'))
const bar = 'ui-conversation/src/client/skeleton/InputBar'
const load = path => readFileSync(new URL(path, client), 'utf8').replaceAll('\r\n', '\n')
const source = load(bar + '.tsx')
const styles = load(bar + '.module.css')
const theme = load('ui-theme/src/styles/design-platform.css')
const tokens = [load('ui-theme/src/styles/base.css'),theme,load('ui-theme/src/styles/gradient-shadow-text.css')]
  .join('\n').replace('  background-color: var(--dsw-alias-bg-base);','')
const darkRules = tokens.match(/^body\[data-ds-dark-theme\][^{]*\{[^}]*\}/gm).join('\n')
const modelTheme = tokens.replaceAll('body[data-ds-dark-theme]',"html[data-theme='dark'] body")
  + '\n@media (prefers-color-scheme: dark) {\n'
  + darkRules.replaceAll('body[data-ds-dark-theme]',"html:not([data-theme='light']) body") + '\n}'

function required(text, pattern) {
  const match = text.match(pattern)
  assert.ok(match, 'Desktop composer source changed: ' + pattern)
  return match[1]
}
const stop = required(source, /{primaryStops \? \(\s*(<svg\b[^]*?<\/svg>)/)
const send = required(source, /<IconTriangleRightFillRegular [^]*?\) : \(\s*(<svg\b[^]*?<\/svg>)/)
assert.match(stop, /<rect /)
assert.match(send, /<path /)
function palette(scope) {
  const rules = [...theme.matchAll(/^([^{\n]+) \{([^}]+)\}/gm)]
    .filter(([, selector]) => selector === scope).map(([, , body]) => body).join('\n')
  return ['button-info-fill', 'button-info-hover', 'label-on-color'].map(name => {
    const key = '--dsw-alias-' + name
    const token = required(rules, new RegExp(key + ': var\\((--[\\w-]+)\\)'))
    const value = required(rules, new RegExp(token + ': ([^;]+);'))
    return key + ': ' + value + ';'
  }).join('\n')
}
const light = palette('body')
const dark = palette('body[data-ds-dark-theme]')
const selector = '.ai-input-footer .ai-send-btn'
const css = `
${modelTheme}
.zx-model { min-width:0; order:1; margin-left:auto; font-family:var(--dsw-font-family); }
.zx-model button[aria-haspopup="menu"] { max-width:100%; font-family:inherit; }
.ai-input-footer:has(.zx-model) .ai-send-btn { order:2; margin-left:0; flex-shrink:0; }
[data-menu-material] { font-family:var(--dsw-font-family); }
${selector} {
  ${light}
  ${required(styles, /^\.primary \{([^}]+)\}/m)}
  box-sizing: border-box;
  padding: 0;
  margin-left: auto;
}
[data-theme='dark'] ${selector} { ${dark} }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']):not([data-theme='dark']) ${selector} { ${dark} }
}
@media (hover: hover) {
  ${selector}:hover:not(:disabled) { ${required(styles, /\.primary:hover:not\(:disabled\) \{([^}]+)\}/)} }
}
${selector}:disabled { ${required(styles, /^\.primary:disabled \{([^}]+)\}/m)} }
`

// The pinned Word and Slides panels own the chat state. In Sheets it lives
// in App and flows through ExcelShell to AiChatPanel.
function withoutAccounting(file, code, replace) {
  const change = (from, to = '') => { code = replace(code, from, to) }
  change('  type AiTokenUsageView,\n')
  if (file.endsWith('/App.tsx') || file.endsWith('/AiPanel.tsx')) {
    change('  addTokenUsage,\n')
    change(required(code, /(  \/\*\* tokens billed so far[^\n]*\n  const runUsageRef = [^\n]+\n  \/\*\* tokens billed across[^\n]*\n  const \[sessionUsage, setSessionUsage\] = [^\n]+\n)/))
    change(required(code, /(        onUsage: \(usage\) => \{\n          runUsageRef[^\n]+\n          setSessionUsage[^\n]+\n          patchLastAssistant[^\n]+\n        \},\n)/))
    code = code.replace(/^ +runUsageRef\.current = undefined\n/gm,'')
  }
  if (file.endsWith('/App.tsx')) {
    change('        {...(sessionUsage !== undefined ? { sessionUsage } : {})}\n')
    return code
  }
  if (file.includes('/sheets/')) {
    change('  sessionUsage,\n')
    change(required(code, /(  \/\*\* tokens billed across the session[^\n]+\n  readonly sessionUsage\?: AiTokenUsageView[^\n]*\n)/))
    if (file.endsWith('/ExcelShell.tsx')) {
      change('          sessionUsage={sessionUsage}\n')
      return code
    }
  }
  change(required(code, /(  \/\*\* tokens the provider billed for this reply[^\n]+\n  (?:readonly )?usage\?: AiTokenUsageView[^\n]*\n)/))
  return code
}

export function withComposer(file, code, replace) {
  if (!/\/apps\/(docs|sheets|slides)\/src\/renderer\//.test(file)) return code
  if (/\/(?:ai\/Ai(?:Chat)?Panel|sheets\/src\/renderer\/(?:App|ExcelShell))\.tsx$/.test(file)) {
    code = withoutAccounting(file,code,replace)
  }
  // This is a reviewed draft, never an instruction to auto-run an AI turn.
  if (file.endsWith('/docs/src/renderer/App.tsx')) {
    // A side-by-side chat owns this preference for one frame only.
    const initial="  const [showAi, setShowAi] = useState(() => aiPanelInitiallyOpen('aidocs.showAi'))"
    code=replace(code,initial,`  const zxBeside = window.parent !== window && new URL(location.href).searchParams.get('zxBeside') === '1'
  const [showAi, setShowAi] = useState(() => !zxBeside && aiPanelInitiallyOpen('aidocs.showAi'))`)
    const remember="rememberAiPanelOpen('aidocs.showAi', showAi)"
    code=replace(code,remember,'if (!zxBeside) '+remember)
    const anchor='  const setAiPreset = hostAi.setPreset'
    return replace(code,anchor,anchor+`
  useEffect(()=>{
    const compose=(e:CustomEvent<string>)=>{ setShowAi(true); setAiPresetRaw({text:e.detail,nonce:Date.now(),autoRun:false}); e.preventDefault() }
    const reveal=()=>setShowAi(true)
    window.addEventListener('zx-compose',compose)
    window.addEventListener('zx-show-chat',reveal)
    return ()=>{
      window.removeEventListener('zx-compose',compose)
      window.removeEventListener('zx-show-chat',reveal)
    }
  },[])`)
  }
  if (file.endsWith('/sheets/src/renderer/ExcelShell.tsx')) {
    const anchor='  const aiSidebarEnabled = useAiSidebarEnabled(setIsCopilotOpen)'
    return replace(code,anchor,anchor+`
  useEffect(()=>{
    const expand=()=>setIsCopilotOpen(true)
    window.addEventListener('zx-compose',expand)
    return ()=>window.removeEventListener('zx-compose',expand)
  },[])`)
  }
  if (file.endsWith('/renderer/main.tsx')) {
    code = replace(code, "import '@genoffice/ui/ai-usage.css'\n", '')
    return replace(code, "import '@genoffice/ui/ai-model-picker.css'\n", '')
  }
  if (file.endsWith('/renderer/styles.css')) {
    const old = required(code, /(\/\* icon-only enter key:[^]*?\.ai-send-btn\.ai-stop-btn:hover \{[^}]*\})/)
    const lockedModel = file.includes('/docs/') ? `
.zx-model button[aria-haspopup="menu"]:disabled { color:var(--dsw-alias-label-secondary); opacity:1; }
.zx-model button[aria-haspopup="menu"]:disabled svg { visibility:hidden; }` : ''
    return replace(code, old, css + lockedModel)
  }
  if (!/\/ai\/Ai(Chat)?Panel\.tsx$/.test(file)) return code
  const change = (from, to = '') => { code = replace(code, from, to) }
  change('  AiUsageChip,\n')
  change(required(code, /( *\{(?:entry\.role === 'assistant' && )?entry\.usage && \(\s*<div className="ai-message-usage">\s*<AiUsageChip usage=\{entry\.usage\} lang=\{lang\} \/>\s*<\/div>\s*\)\}\n)/))
  change('              {sessionUsage && <AiUsageChip usage={sessionUsage} session lang={lang} />}\n')
  change('  AiModelPicker,\n  type AiModelPickerBridge,\n')
  change(required(code, /(const MODEL_BRIDGE: AiModelPickerBridge = \{[^]*?\n\}\n\n)/))
  // First send assigns a session ID to the same Word binding. Keep its selected
  // model until zxLoad actually switches document or conversation.
  const modelPicker = file.includes('/docs/')
    ? '{(!zxUnified || zxBound.current) && <OfficeModelPicker key={zxSeq.current} scope={zxBound.current} locked={busy || zxLoadingList} />}'
    : '<OfficeModelPicker locked={'+(file.includes('/sheets/')?'aiBusy':'busy')+'} />'
  change('              <AiModelPicker bridge={MODEL_BRIDGE} lang={lang} />\n',
    '              '+modelPicker+'\n')
  code='import { OfficeModelPicker } from '+picker+'\n'+code
  change(required(code, /(import sendEnterOn [^\n]+\nimport sendEnterOff [^\n]+\nimport sendStop [^\n]+\n)/))
  if(file.includes('/apps/slides/')){
    change('<img src={sendStop} alt="" aria-hidden />',stop)
    change('<img src={input.trim() ? sendEnterOn : sendEnterOff} alt="" aria-hidden />',send)
    return code
  }
  change(required(code, /(          sendIconEnabled=\{<img [^\n]+\n          sendIconDisabled=\{<img [^\n]+\n          stopIcon=\{<img [^\n]+)/),
    '          sendIconEnabled={' + send + '}\n          stopIcon={' + stop + '}')
  return code
}
