import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
export async function layeredCheck({ page, app, desk, capture, shots }) {
  const emp =
    process.env.HR_LAYOUT === 'layer-person' ||
    (process.env.HR_LAYOUT === 'reading-roles' && process.env.HR_READER === 'person')
  page.setDefaultTimeout(25000)
  const sample = !emp && process.env.HR_SAMPLE_OVERVIEW === '1'
  await app.evaluate(
    ({ BrowserWindow }, sample) =>
      BrowserWindow.getAllWindows()[0].setContentSize(sample ? 1730 : 1500, sample ? 1830 : 900),
    sample,
  )
  await page.getByRole('button', { name: emp ? '员工画像' : '组织画像', exact: true }).click()
  if (emp) {
    if (process.env.HR_SAMPLE) {
      await desk.getByLabel('搜索员工').fill(process.env.HR_SAMPLE)
      await page.waitForTimeout(600)
    }
    const person = desk.locator('.rg-person')
    await (
      process.env.HR_DEPT
        ? desk
            .locator('.rg-table tbody tr')
            .filter({ hasText: process.env.HR_DEPT })
            .filter({ hasText: process.env.HR_SAMPLE ?? '' })
            .locator('.rg-person')
        : person
    )
      .first()
      .click()
  }
  if (process.env.HR_LAYOUT === 'reading-roles') {
    const title = emp ? '能力素质' : '工时投入'
    await desk.locator('nav.hw-tabs').getByText(title, { exact: true }).click()
    const frame = desk.locator('.ly[data-dimension="' + title + '"]')
    const btn = (name) => frame.getByRole('button', { name, exact: true })
    await btn('全面').click()
    await desk.getByRole('combobox', { name: '选择画像模型' }).selectOption({ label: 'MiMo-V2.6-Flash' })
    const reads = () => page.evaluate(() => window.profileReads.filter((v) => v === 'generate').length)
    const start = await reads()
    const text = []
    for (const role of ['领导', '人力']) {
      await btn(role + '视角').click()
      await btn('智询专业解读').click()
      const box = frame.locator('.ly-reading')
      await box
        .getByText(/重新解读|失败|校验|不可用|不一致/)
        .first()
        .waitFor({ timeout: 165000 })
      assert.equal(await btn('重新解读').count(), 1, await box.innerText())
      const content = await box.innerText()
      const paragraphs = box.locator('.hr-reading-body > p')
      const labels = await paragraphs.locator('b').allTextContents()
      assert.deepEqual(labels, labels.length === 2 ? ['总结', '知悉'] : ['总结', '知悉', '关注'])
      for (const line of await paragraphs.allTextContents()) assert.doesNotMatch(line, /[\r\n]/)
      text.push(await box.locator('p').last().innerText())
      console.log(role, content.slice(0, 285))
      await capture(title + role + '技能解读')
      await btn('查看依据').click()
      assert.match(await box.locator('.ly-proof').innerText(), emp ? /hr-competency/ : /hr-org-hours/)
    }
    assert.notEqual(text[0], text[1])
    await btn('领导视角').click()
    assert.equal(await btn('重新解读').count(), 1)
    assert.equal(await reads(), start + 2)
    console.log('PASS dual role, skill, sources and session reuse')
    return
  }
  const dims = emp
    ? ['员工概览', '基本信息', '关键历练', '能力素质', '成就信息', '工作投入']
    : ['组织概览', '组织结构', '人员配置', '组织能力', '工时投入']
  const counts = emp ? [6, 5, 7, 6, 6, 6] : [9, 5, 8, 6, 11]
  for (const [i, title] of dims.entries()) {
    if (i) await desk.locator('nav.hw-tabs').getByText(title, { exact: true }).click()
    const frame = desk.locator('.ly[data-dimension="' + title + '"]')
    await frame.waitFor()
    const button = (name) => frame.getByRole('button', { name, exact: true })
    for (const mode of ['精简', '全面']) {
      await button(mode).click()
      if (mode === '全面') {
        await frame.getByText('正在读取全面明细').waitFor({ state: 'hidden' })
        assert.equal(await frame.locator('[role=alert]').count(), 0, title)
        assert.equal(await frame.locator('.ly-section').count(), counts[i], title)
      }
      for (const role of ['人力视角', '领导视角']) {
        await button(role).click()
        assert.equal(await button(role).getAttribute('aria-pressed'), 'true')
        assert.equal(await frame.locator('.ly-note').count(), await frame.locator('.ly-section').count())
        assert.doesNotMatch(await frame.innerText(), /NaN|undefined|Infinity|\[object Object\]/)
      }
      assert.equal(await frame.locator('.ly-top h2').innerText(), '智询分析画布')
      if (!emp && !i) {
        const network = frame.locator('.org-network')
        await network.locator('[data-member]').first().waitFor()
        assert.ok(
          await network
            .locator('.org-units > div button')
            .evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth + 1)),
        )
        await network.getByRole('button', { name: '只看正副职' }).click()
        assert.equal(await network.locator('.org-staff').count(), 0)
        await network.getByRole('button', { name: '全体成员' }).click()
        await network.locator('.org-staff [data-member]').first().waitFor()
        if (process.env.HR_FACE_PACKAGE) {
          const faces = network.locator('[data-member] .bd-face')
          assert.ok(
            await faces.evaluateAll(
              (nodes) => nodes.length > 0 && nodes.every((node) => node.querySelector('svg,img')),
            ),
          )
          if (sample && mode === '精简') {
            const search = network.getByLabel('搜索当前分支')
            await search.fill('纪检办公室')
            const photos = network
              .locator('.org-branch')
              .filter({ hasText: '纪检办公室' })
              .locator('[data-member] .bd-face img')
            await photos.nth(5).waitFor()
            assert.equal(
              await photos.evaluateAll(async (imgs) => {
                await Promise.all(imgs.map((img) => img.decode()))
                return new Set(imgs.map((img) => img.src)).size
              }),
              6,
            )
            await capture('组织概览部门头像')
            await search.clear()
            await network.locator('.org-branch').nth(2).locator('[data-member]').first().waitFor()
            console.log('PASS overview staff icons and six distinct decoded photos')
          }
        }
        assert.deepEqual(await frame.locator('.vp-kpis button > span').allTextContents(), [
          '在册人数',
          '在岗人数',
          '出差人数',
          '休假人数',
          '人均周工时',
          '有效人周',
        ])
        assert.equal(await frame.locator('.vp-kpis + .canvas-reading + .org-network').count(), 1)
        assert.deepEqual(
          await frame
            .locator('.ly-section .wk-region-head h3')
            .allTextContents()
            .then((a) => a.slice(0, 3)),
          ['人员规模与构成', '人才与工作投入', '人员背景与任职'],
        )
        assert.equal(await frame.locator('.ly-section').first().locator('.ly-card').count(), 3)
        assert.match(await frame.innerText(), /现部门任职年限/)
      }
      if (emp && i === 3) assert.match(await frame.locator('[data-example=true]').innerText(), /工作表现评价/)
      if (!emp && i === 2) {
        assert.ok((await frame.locator('.vp-panel[data-panel] .vp-composition').count()) >= 2)
        if (mode === '全面') assert.match(await frame.innerText(), /海外背景/)
      }
      assert.equal(await desk.locator('.ly-divider').count(), 0)
      assert.equal(await desk.locator('[data-card]:not(.ly [data-card])').count(), 0)
      const ids = await frame.locator('[data-card]').evaluateAll((items) => items.map((el) => el.dataset.card))
      assert.equal(ids.length, new Set(ids).size)
      assert.equal(await frame.locator('[data-panel]:not(.wk-tile)').count(), 0)
      if (i === 3 && emp && mode === '全面') {
        const extra = frame.locator('[data-panel]').filter({ hasText: '岗位专业技能及等级' }).first()
        const native = frame.locator('[data-card=cert]')
        assert.equal(await frame.locator('.wk-grid:has([data-card=cert]):has([data-panel])').count(), 1)
        await extra.getByTitle('加入联动分析').click()
        await native.getByTitle('加入联动分析').click()
        const tray = desk.locator('.ot-link')
        assert.match(await tray.innerText(), /岗位专业技能及等级/)
        assert.match(await tray.innerText(), /资格清单/)
        assert.ok(await tray.getByText('联合分析', { exact: true }).isEnabled())
        await tray.getByText('清空', { exact: true }).click()
        await extra.locator('.wk-switch button').last().click()
        assert.notEqual(await extra.getAttribute('data-mode'), 'table')
        await extra.getByTitle('表格').click()
        assert.equal(await extra.getAttribute('data-mode'), 'table')
        await capture('技能与资格同区')
      }
      if (!emp && !i) {
        const annual = await frame.locator('[data-panel] [role=img]').first().getAttribute('aria-label')
        await frame.locator('.ly-card .bd-plot canvas').first().waitFor()
        assert.ok(
          await frame
            .locator('.ly-card .bd-plot')
            .first()
            .evaluate((el) => el.clientHeight > 80),
        )
        assert.match(annual, /2021 1511.*2025 1523/)
      }
      const main = desk.locator('main')
      assert.ok(await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 2), title + ' overflow')
      if (mode === '全面') {
        if (!emp && i === 2) {
          const choose = frame.getByRole('combobox', { name: '近五年人员变化 · 当前在册回溯年度' })
          await choose.selectOption('2026')
          const table = choose.locator('..').locator('..').locator('tbody')
          assert.match(await table.innerText(), /轮岗\s+5\s+7/)
          assert.doesNotMatch(await table.innerText(), /2025/)
          await choose.selectOption('')
        }
        if (emp && i === 3) {
          assert.match(await frame.innerText(), /岗位专业技能及等级/)
          assert.match(await frame.innerText(), /评价分项与变化/)
        }
        await button('查看依据').click()
        await frame.locator('.ly-proof').waitFor()
        await button('记下安排').click()
        await frame.locator('textarea').fill('test-' + i)
        await button('人力视角').click()
        await button('记下跟进事项').click()
        assert.equal(await frame.locator('textarea').inputValue(), '')
        await button('领导视角').click()
        await button('记下安排').click()
        assert.equal(await frame.locator('textarea').inputValue(), 'test-' + i)
        await button('记下安排').click()
      }
      if (sample) {
        if (mode === '全面')
          await frame
            .locator('[data-area="人员背景与任职"]')
            .evaluate((el) => el.scrollIntoView({ block: 'start' }))
        else
          await main.evaluate((el) => {
            el.scrollTop = 0
          })
        await page.waitForTimeout(400)
        if (mode === '精简') await capture('工作台组织概览')
        assert.ok(
          await frame
            .locator('.ly-section')
            .first()
            .locator('.ly-card')
            .nth(0)
            .locator('header > button')
            .first()
            .isEnabled(),
        )
        assert.ok(
          await frame
            .locator('[data-area="人才与工作投入"] .vp-list strong')
            .evaluateAll((els) => els.length > 0 && els.every((el) => el.clientHeight < 24)),
        )
        const { x, y, width, height } = await main.boundingBox()
        const end = await frame
          .locator(mode === '全面' ? '.org-compare' : '[data-area="人员背景与任职"]')
          .boundingBox()
        const start =
          mode === '全面' ? (await frame.locator('[data-area="人员背景与任职"]').boundingBox()).y - 4 : y
        const bottom = mode === '全面' ? end.y + end.height + 5 : end.y - 6
        const rect = {
          x: Math.round(x),
          y: Math.round(start),
          width: Math.floor(width),
          height: Math.floor(Math.min(y + height, bottom) - start),
        }
        const png = await app.evaluate(
          async ({ BrowserWindow }, rect) =>
            (await BrowserWindow.getAllWindows()[0].webContents.capturePage(rect, { stayHidden: true }))
              .toPNG()
              .toString('base64'),
          rect,
        )
        await writeFile(
          join(process.env.HR_EVIDENCE, mode === '精简' ? '组织概览样板.png' : '补充结构.png'),
          Buffer.from(png, 'base64'),
        )
        console.log('PASS', title, mode, await frame.locator('.ly-card').count(), 'cards')
        if (mode === '全面') return
        continue
      }
      if (mode === '全面' || i === 0) await capture(title + mode)
      console.log('PASS', title, mode, await frame.locator('.ly-card').count(), 'cards')
    }
  }
  const reads = await page.evaluate(() =>
    window.profileReads
      .filter((v) => v.startsWith('{'))
      .map((v) => JSON.parse(v).detail)
      .filter(Boolean),
  )
  assert.equal(new Set(reads).size, dims.length - 1)
  assert.equal(reads.length, dims.length - 1)
  if (!emp) {
    await desk.locator('.ly .mg-comparison').waitFor()
    await desk.locator('.ly .mg-comparison').scrollIntoViewIfNeeded()
    await shots('组织工时比较')
    const card = desk.locator('.ly [data-card=compare]')
    for (const [title, mode] of [
      ['热力图', 'heat'],
      ['箱线图', 'box'],
      ['条形图', 'bar'],
    ]) {
      await card
        .locator('button[title="' + title + '"]')
        .first()
        .click()
      assert.equal(await card.getAttribute('data-mode'), mode)
    }
    await card.locator('.mg-table button').filter({ hasText: '集团本部' }).first().click()
    await desk.locator('.ly .mg-comparison').getByText('部门对比', { exact: true }).waitFor()
    await desk.locator('.ly .mg-comparison').scrollIntoViewIfNeeded()
    await capture('部门比较')
    if (process.env.HR_LIVE === '1') {
      page.setDefaultTimeout(165000)
      await desk.getByRole('combobox', { name: '选择画像模型' }).selectOption({ label: 'MiMo-V2.6-Flash' })
      const frame = desk.locator('.ly')
      await frame.getByText('人力视角', { exact: true }).click()
      await frame.getByText('智询专业解读', { exact: true }).click()
      await frame
        .getByText(/重新解读|生成失败/)
        .first()
        .waitFor()
      assert.equal(await frame.getByText('重新解读').count(), 1)
      await frame.getByText('领导视角', { exact: true }).click()
      await frame.getByText('人力视角', { exact: true }).click()
      assert.equal(await frame.getByText('重新解读').count(), 1)
      console.log('PASS live role + cached reading')
    }
  }
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 820))
  await desk.locator('nav.hw-tabs').getByText(dims[1], { exact: true }).click()
  await shots(dims[1] + '窄窗')
  console.log('PASS scope cache', reads)
}
