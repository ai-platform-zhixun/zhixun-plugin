import {kwSource} from '../scripts/dev-paths.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { withComposer } from '../scripts/composer.mjs'

for (const kind of ['docs','sheets','slides']) {
  test(`${kind} does not collect or render model usage`,async () => {
    const panel = kind === 'sheets' ? 'AiChatPanel' : 'AiPanel'
    const file = `/apps/${kind}/src/renderer/ai/${panel}.tsx`
    const url = kwSource(file)
    const source = (await readFile(url,'utf8')).replaceAll('\r\n','\n')
    const replace = (text,from,to) => {
      assert.equal(text.split(from).length,2)
      return text.replace(from,() => to)
    }
    const code = withComposer(file,source,replace)
    assert.match(code,/<OfficeModelPicker /)
    assert.doesNotMatch(code,/AiModelPicker|MODEL_BRIDGE|openAiModelSettings/)
    assert.equal(source.match(/<AiUsageChip\b/g)?.length,2)
    assert.doesNotMatch(code,/AiUsageChip|ai-message-usage|ai-usage-chip/)
    assert.equal(code.match(/sessionUsage|runUsageRef|onUsage|addTokenUsage|AiTokenUsageView/g),null)
    if (kind==='sheets') {
      for (const name of ['App','ExcelShell']) {
        const entry=`/apps/sheets/src/renderer/${name}.tsx`
        const input=await readFile(kwSource(entry),'utf8')
        const output=withComposer(entry,input.replaceAll('\r\n','\n'),replace)
        assert.equal(output.match(/sessionUsage|runUsageRef|onUsage|addTokenUsage|AiTokenUsageView/g),null)
        if(name==='App')assert.match(output,/readExternalLinkUsage/)
      }
    }
  })
}
