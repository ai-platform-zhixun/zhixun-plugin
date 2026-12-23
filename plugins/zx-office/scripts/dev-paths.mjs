import {createRequire} from 'node:module'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

// Only optional acceptance fixtures use the developer data directory.
export const devUrl=new URL('../../../../../AI_Project_Dev/',import.meta.url)
export const devRoot=fileURLToPath(devUrl)
export const kw=fileURLToPath(new URL('../engine',import.meta.url))
export const upstream=fileURLToPath(new URL('../third-party/genoffice',import.meta.url))
export const requireKw=createRequire(join(kw,'package.json'))
export const wordSample=process.env.ZX_OFFICE_WORD_SAMPLE||fileURLToPath(new URL('../.evidence/original.docx',import.meta.url))
export const kwSource=file=>join(kw,file)

// Only full host acceptance uses a checkout. No host code is loaded at build time.
export const desktopUrl=new URL('../../../../zhixun-desktop/',import.meta.url)
export const desktopPath=fileURLToPath(desktopUrl)
export const desktopFile=path=>new URL(path,desktopUrl)

export const requireDesktop=createRequire(desktopFile('packages/core/agent-loop/package.json'))
