import {createRequire} from 'node:module'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

// Only build and acceptance tools may use these local inputs.
export const devUrl=new URL('../../../../../AI_Project_Dev/',import.meta.url)
export const devRoot=fileURLToPath(devUrl)
const lab=join(devRoot,'KnowWork-research')
export const kw=join(lab,'GenOffice-KW')
export const upstream=join(lab,'GenOffice')
export const requireKw=createRequire(join(kw,'package.json'))
export const wordSample=join(lab,'DualWriteLab/word-run-q6UhC4/original.docx')
export const kwSource=file=>join(kw,file)

export const desktopUrl=new URL('../../../../zhixun-desktop/',import.meta.url)
export const desktopPath=fileURLToPath(desktopUrl)
export const desktopFile=path=>new URL(path,desktopUrl)

export const requireDesktop=createRequire(desktopFile('packages/core/agent-loop/package.json'))
