import {createRequire} from 'node:module'
import {join} from 'node:path'

const {startOffice}=createRequire(import.meta.url)(join(process.cwd(),'server.cjs'))
const stop=await startOffice()
process.once('message',async command=>{
  if(command!=='stop')throw Error('Unknown standalone command')
  await stop()
  process.disconnect()
})
