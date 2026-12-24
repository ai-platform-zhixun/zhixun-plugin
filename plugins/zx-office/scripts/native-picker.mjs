import { basename, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

/** Drive the file picker belonging to the isolated Office test instance. */
export async function nativePicker(path,cancel=false){
  const owner = ['native-test.mjs','home-test.mjs'].some(file=>process.argv[1]===join(import.meta.dirname,file)) ? ['-OwnerPid',String(process.pid)] : []
  const {stdout}=await promisify(execFile)('pwsh',['-NoProfile','-File',join(import.meta.dirname,'dialog.ps1'),'-Path',...(Array.isArray(path)?[path.map(p=>basename(p)).join('|'),'-Attendance']:[path]),...owner,...(cancel?['-Cancel']:[])],{windowsHide:true,timeout:18000})
  if(process.env.ZX_VERIFY_PICKER==='1')console.log(stdout.trim())
}
