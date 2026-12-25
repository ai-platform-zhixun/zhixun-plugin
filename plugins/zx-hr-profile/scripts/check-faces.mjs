import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { thumbnails } from './demo-faces.mjs'

export async function checkFaces({ page, desk, capture, standalone = false }) {
  page.setDefaultTimeout(35000)
  const faces = standalone ? await thumbnails(process.env.HR_FACE_DIR) : {}
  const codes = new Set((await readdir(process.env.HR_FACE_DIR)).map(f => f.slice(0, -4)))
  const click = name => desk.getByRole('button', { name, exact: true }).click()
  const names = new Map()
  async function photo(parent, expected) {
    const img = parent.locator('.bd-face img')
    await img.waitFor()
    const match = await img.evaluate(async (el, src) => {
      await el.decode()
      const r = el.getBoundingClientRect()
      const frame = el.parentElement.getBoundingClientRect()
      return el.getAttribute('src') === src && el.naturalWidth === 192 && el.naturalHeight === 192 &&
        r.width >= 16 && Math.abs(r.width - frame.width) < 2 && Math.abs(r.height - frame.height) < 2 &&
        (Math.abs(r.width - r.height) < 1 || getComputedStyle(el).objectFit === 'cover')
    }, expected)
    assert.ok(match, 'Incorrect portrait, shape or size')
  }
  await click('员工画像')
  const rows = desk.locator('.rg-person')
  await rows.first().waitFor()
  const vectors = await rows.locator('.bd-face svg').evaluateAll(nodes => nodes.map(n => n.outerHTML))
  assert.equal(new Set(vectors).size, 2)
  assert.equal(vectors.length + await rows.locator('.bd-face img').count(), 25)
  await capture('全员花名册')
  await click('下一页')
  await rows.first().waitFor()
  await click('上一页')
  await rows.first().waitFor()
  assert.ok(await rows.locator('.bd-face svg').first().evaluate(el => el.outerHTML) === vectors[0])
  if (standalone) {
    const seen = new Set()
    const counts = new Map()
    for (let n = 1; n <= 62; n++) {
      await desk.getByText(n + ' / 62', {exact:true}).waitFor()
      const items = await rows.evaluateAll(buttons => buttons.map(b => [
        b.querySelector('small').innerText,
        b.querySelector('.bd-face svg')?.outerHTML,
        b.querySelector('.bd-face img')?.getAttribute('src'),
      ]))
      assert.equal(items.length, n === 62 ? 7 : 25)
      for (const [id, icon, src] of items) {
        assert.ok(!seen.has(id))
        seen.add(id)
        if (codes.has(id)) assert.ok(src && src === faces[id])
        else {
          assert.ok(icon && !src)
          counts.set(icon, (counts.get(icon) ?? 0) + 1)
        }
      }
      if (n < 62) await click('下一页')
    }
    assert.equal(seen.size, 1532)
    assert.deepEqual([...counts.values()].sort(), [627, 899])
    console.log('PASS all 62 pages, 1532 distinct codes, 6 matched photos and 1526 shared icons')
    await click('首页')
    await desk.getByText('1 / 62', {exact:true}).waitFor()
  }
  await desk.locator('aside button').filter({ hasText: '集团本部' }).click()
  await desk.locator('aside section button').filter({ hasText: '交易部' }).first().click()
  await rows.locator('svg').nth(13).waitFor()
  const sample = rows.first()
  const sampleName = await sample.locator('strong').evaluate(el => el.firstChild.textContent.trim())
  const svg = await sample.locator('.bd-face svg').evaluate(el => el.outerHTML)
  await sample.click()
  assert.ok(await desk.locator('.px-id .bd-face svg').evaluate(el => el.outerHTML) === svg)
  await capture('插画员工画像')
  await click('返回花名册')
  await rows.first().waitFor()
  await desk.locator('aside section button').filter({ hasText: '纪检办公室' }).first().click()
  await rows.locator('img').nth(5).waitFor()
  assert.equal(await rows.count(), 6)
  for (let i = 0; i < 6; i++) {
    const row = rows.nth(i)
    const id = await row.locator('small').innerText()
    assert.ok(codes.delete(id), 'Unexpected staff code')
    if (!standalone) faces[id] = await row.locator('img').getAttribute('src')
    await photo(row, faces[id])
    const name = await row.locator('strong').evaluate(el => el.firstChild.textContent.trim())
    names.set(name, faces[id])
    if (i === 0) {
      await capture('花名册')
      if (standalone) {
        await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''))
        await capture('花名册-深色')
        await page.evaluate(() => document.body.removeAttribute('data-ds-dark-theme'))
      }
    }
    await row.click()
    const profile = desk.locator('.px-id')
    await photo(profile, faces[id])
    assert.ok((await profile.innerText()).includes(id))
    if (i === 0) {
      await capture('员工画像')
      await click('传统看板')
      await photo(desk.locator('.bd-profile'), faces[id])
      await click('传统看板')
      await photo(profile, faces[id])
    }
    await click('返回花名册')
    await photo(row, faces[id])
  }
  assert.equal(new Set(names.values()).size, 6)
  await click('返回首页')
  await click('组织画像')
  await click('组织结构')
  await desk.getByLabel('搜索当前分支').fill('交易部')
  const sampleBranch = desk.locator('.org-branch').filter({ hasText: '交易部' }).first()
  await sampleBranch.locator('[data-member]').first().waitFor()
  const expand = sampleBranch.getByRole('button', {name:'全部展开'})
  if (await expand.isVisible()) await expand.click()
  const match = sampleBranch.locator('[data-member]').filter({has:page.getByText(sampleName, {exact:true})})
  assert.ok(await match.locator('.bd-face svg').evaluate(el=>el.outerHTML) === svg)
  await capture('插画组织架构')
  await desk.getByLabel('搜索当前分支').fill('纪检办公室')
  const branch = desk.locator('.org-branch').filter({ hasText: '纪检办公室' })
  const members = branch.locator('[data-member]')
  await members.nth(5).waitFor()
  assert.equal(await members.count(), 6)
  const seen = new Set()
  for (const member of await members.all()) {
    const name = await member.locator('b').innerText()
    await photo(member, names.get(name))
    seen.add(name)
  }
  assert.equal(seen.size, 6)
  await members.first().scrollIntoViewIfNeeded()
  await capture('组织架构')
  if (standalone) {
    await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''))
    await capture('组织架构-深色')
  }
  const first = members.first()
  const current = await first.locator('b').innerText()
  await first.click()
  await photo(desk.locator('.px-id'), names.get(current))
  if (standalone) await capture('员工画像-深色')
  const face = desk.locator('.px-id .bd-face')
  await face.locator('img').evaluate(el => { el.src = 'data:image/jpeg;base64,QQ==' })
  await face.locator('img').waitFor({ state: 'detached' })
  assert.ok(vectors.includes(await face.locator('svg').evaluate(el => el.outerHTML)))
  console.log('PASS 6 portraits and two shared icons, directory, profile, organization, classic board, return and broken photo')
  if (!standalone) {
    await desk.locator('.hr-back:visible').first().click()
    await click('返回首页')
  }
}
