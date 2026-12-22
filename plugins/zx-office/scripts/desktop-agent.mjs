// The agent integration fixtures must load a single copy of the desktop runtime.
import {pathToFileURL} from 'node:url'
import {desktopFile,requireDesktop} from './dev-paths.mjs'
const loadHost=name=>import(pathToFileURL(requireDesktop.resolve(name)).href)
export const {Context}=await loadHost('@deepseek-ai/cordis')
export const {default:AgentLoop}=await loadHost('@deepseek-ai/dsh-agent-loop')
export const {mountAgentLoopTestDependencies}=await import(desktopFile('packages/test-support/agent-loop-testkit/lib/index.js').href)
export const {createUserMessage}=await loadHost('@deepseek-ai/dsh-llm')
export const {SessionId}=await loadHost('@deepseek-ai/dsh-session')
export const { MockAdapter, textResponse }=await requireDesktop('tsx/esm/api').tsImport(desktopFile('packages/core/agent-loop/tests/mock-adapter.ts').href,import.meta.url)
