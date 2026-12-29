import zoomStyles from './workbench-zoom.css'
import talentStyles from './talent.css'
import quarterlyStyles from './quarterly.css'
import peerStyles from './peer-board.css'
import priorityStyles from './work-priorities.css'
import leader from './leader.css'
import employeeStyles from './employee-dashboard.css'
import insightSignals from './insight-signals.css'
import rotationStyles from './rotation.css'
import travelStyles from './travel.css'
import reviewStyles from './review360.css'
import topicBoard from './topic-board.css'
import readingDensity from './reading-density.css'
import { ConversationHost, type HostConversation } from './PortraitConversation'
import chat from './chat.css'
import insightPage from './insight-page.css'
import layered from './layered.css'
import network from './network.css'
import register from './register.css'
import boards from './boards.css'
import layout from './layout.css'
import density from './insights.css'
import portrait from './portrait.css'
import weknora from './weknora.css'
import report from './report.css'
import hours from './hours.css'
import type { ComponentType } from 'react'
import { OverviewEntry } from './overview-entry'
import { request } from './Scope'
import { Workbench } from './Workbench'
import home from './home.css'
import entryPhoto from './entry-light.png'
import leadership from './leadership.css'
import portraitV2 from './portrait-v2.css'
import questionStyles from './organization-review.css'
import capabilityStyles from './capability-review.css'
import staffStyles from './staff-review.css'
import structureStyles from './structure-review.css'
import focusStyles from './focus.css'
import orgStyles from './org-insights.css'
declare const __HR_UTILITIES__: string
import engine from './engine.css'
import galleryStyles from './tag-gallery.css'
import resultsStyles from './result-library.css'
import queueStyles from './task-console.css'
import demoStyles from './analysis-demo.css'
import knowledgeStyles from './knowledge/knowledge.css'
import tags from './tags.css'
import management from './tag-library.css'
import sourceFields from './source-fields.css'
import atlas from './tag-atlas.css'
import workspace from './workspace.css'
import views from './views.css'
export const name = 'zx-hr-profile'
export const inject = ['slots', 'layout']
type Dispose = () => void
interface Client {
  slots: {
    inject: (slot: string, setup: () => Dispose) => Dispose
    register: (
      options: { name: string; id?: string; key?: string; order?: number; label?: string },
      view: ComponentType<{ renderFactorySlot?: HostConversation }>,
    ) => Dispose
  }
  layout: { selectPanel: (key: string | null) => void }
  effect: (setup: () => Dispose, label: string) => void
  get: (key: 'worktableDrawer') => { hasPanel?: (key: string) => boolean } | undefined
  on: (event: 'internal/service', watch: (key: string) => void) => Dispose
}
function Icon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="16.5" cy="8" r="3.5" fill="#f28354" />
      <path d="M11 19a5.5 5.5 0 0 1 11 0Z" fill="#f28354" />
      <circle cx="9" cy="7" r="4" fill="#2871d2" />
      <path d="M1 20a8 8 0 0 1 16 0Z" fill="#2871d2" />
    </svg>
  )
}
export function apply(ctx: Client) {
  ctx.effect(() => {
    const node = document.createElement('style')
    node.dataset.plugin = name
    node.textContent =
      views +
      '\n' +
      workspace +
      '\n' +
      report +
      '\n' +
      hours +
      '\n' +
      weknora +
      '\n' +
      portrait +
      '\n' +
      density +
      '\n' +
      layout +
      '\n' +
      boards + '\n' + register + '\n' + network + '\n' + layered + '\n' + chat + '\n' + insightPage
    node.textContent += '\n' + engine + '\n' + tags + '\n' + management + '\n' + atlas + '\n' + sourceFields + '\n' + leader + '\n' + readingDensity + '\n' + topicBoard + '\n' + insightSignals + '\n' + travelStyles + '\n' + reviewStyles + '\n' + rotationStyles
    node.textContent += '\n' + demoStyles + '\n' + queueStyles + '\n' + resultsStyles + '\n' + galleryStyles
    node.textContent += '\n' + home + '\n' + __HR_UTILITIES__ + '\n' + leadership
    node.textContent += '\n' + portraitV2 + '\n' + orgStyles + '\n' + focusStyles + '\n' + structureStyles + '\n' + staffStyles + '\n' + knowledgeStyles + '\n' + priorityStyles + '\n' + peerStyles + '\n' + capabilityStyles + '\n' + questionStyles
    node.textContent += '\n' + employeeStyles + '\n' + quarterlyStyles + '\n' + talentStyles + '\n' + zoomStyles
    node.textContent += '\n.zx-hr .hp-home .hp-entry::before{background-image:url("' + entryPhoto + '")}'
    document.head.append(node)
    return () => node.remove()
  }, '人力画像样式')
  ctx.effect(() => {
    const entry = new OverviewEntry(request)
    const stop = ctx.slots.inject('main', () =>
      ctx.slots.register({ name: 'main', key: name }, ({ renderFactorySlot }) => (
        <ConversationHost.Provider value={renderFactorySlot}>
          <Workbench entry={entry} exit={() => ctx.layout.selectPanel(null)} />
        </ConversationHost.Provider>
      )),
    )
    // The local file reader runs in the Windows desktop host.
    const idle = /Windows/.test(navigator.userAgent) && /Electron\//.test(navigator.userAgent)
      ? window.requestIdleCallback(() => entry.prepare(), { timeout: 1800 })
      : undefined
    return () => {
      if (idle !== undefined) window.cancelIdleCallback(idle)
      entry.dispose()
      stop()
    }
  }, '人力画像主面板')
  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.panellist', () => {
        let remove: Dispose | undefined
        function sync() {
          if (ctx.get('worktableDrawer')?.hasPanel?.(name)) {
            remove?.()
            remove = undefined
          } else
            remove ??= ctx.slots.register(
              { name: 'sidebar.panellist', id: name, order: 46, label: '人力画像工作台' },
              Icon,
            )
        }
        const stop = ctx.on('internal/service', (key) => {
          if (key === 'worktableDrawer') sync()
        })
        sync()
        return () => {
          stop()
          remove?.()
        }
      }),
    '人力画像独立入口',
  )
}
