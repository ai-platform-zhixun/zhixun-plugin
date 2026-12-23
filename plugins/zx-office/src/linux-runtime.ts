// Compatibility surface for the Linux build and existing runtime consumers.
import {assertLinuxHost,startWebOffice} from './web-runtime.ts'
export {assertLinuxHost,linuxSidecarArchitecture,linuxEngineEnvironment,LinuxRuntimeError} from './web-runtime.ts'
export type {LinuxRuntimeErrorCode,LinuxModelBridge,LinuxOfficeHandle,StartLinuxOfficeOptions} from './web-runtime.ts'

export async function startLinuxOffice(...args:Parameters<typeof startWebOffice>){
  assertLinuxHost(process.platform,process.arch)
  return startWebOffice(...args)
}
