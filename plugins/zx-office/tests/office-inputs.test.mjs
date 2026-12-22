import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  comparePinnedInputs,
  formatOfficeInputReport,
  parsePeMachine,
} from '../scripts/check-office-inputs.mjs'

const PATCH_SHA = [
  'b1b929d9a95e9d0f4573e70f6589ad88fb4902c3',
  '72496ae957ff65979d8b6d22206c0b64e9c3eb68',
  '9869f480dcf5474f86681790053e977be521712b',
  '0f07d455a20716a8d31b0e66f7a9c6f0af6fbb8c',
  'c5fe4804f1f54c0a79defd3c9160983946ee7359',
]

function fixture() {
  return {
    schemaVersion: 1,
    plugin: {name: 'zx-office', version: '0.29.53'},
    repositories: {
      desktop: {head: 'ef891f9be47c65c26165ff402bb5659a29d86c07', workingTree: {digest: 'current', entries: 1}},
      server: {head: 'fff53c98ddc6b8cddd6450154431f051b0a88dd0', workingTree: {digest: 'clean', entries: 0}},
    },
    engine: {
      kwRevision: 'c5fe4804f1f54c0a79defd3c9160983946ee7359',
      upstreamRevision: 'fa5b3a04aaaa15781f5ec38645cbbb2f7bb7490f',
      patchBaseRevision: '2a1735db2d38ed5220acab51a2d4e890f4ff9d65',
      patches: PATCH_SHA.map((sha, i) => ({
        sha,
        patchId: `p${i}`,
        subject: `patch ${i}`,
      })),
      upstreamModules: [
        {path: 'apps/docs/src/renderer/editor/ai-scope-guard.ts', sha256: 'a'.repeat(64)},
        {path: 'apps/docs/src/renderer/ai/selection-scope.ts', sha256: 'b'.repeat(64)},
      ],
    },
    win32: {
      native: [
        {role: 'xlsx-sidecar', relativePath: 'dist/engine/xlsx-sidecar.exe', sha256: 'c'.repeat(64), bytes: 10, architecture: 'x64'},
        {role: 'win-clipboard-helper', relativePath: 'dist/engine/win-clipboard-helper.exe', sha256: 'd'.repeat(64), bytes: 20, architecture: 'x64'},
      ],
      licenses: [
        {relativePath: 'dist/LICENSE', sha256: 'e'.repeat(64), bytes: 30},
        {relativePath: 'dist/NOTICE', sha256: 'f'.repeat(64), bytes: 40},
      ],
    },
    artifact: {relativePath: 'release/zx-office-0.29.53.tgz', exists: true, sha256: 'ebc2d5a7b03c991645f383605f1af36b41f64ddd4fecc5f9d9aa043808381bd1', bytes: 41993204},
    candidate: {manifest: {exists: false}, installer: {exists: false}},
    pilot: {pinnedOfficeVersion: '0.21.8', matchesWorkingVersion: false},
    tools: {node: 'v24.22.2', git: 'git version 2.50.0', npm: '10.9.0', electron: '44.7.0'},
  }
}

test('comparePinnedInputs accepts the exact pinned engine and artifact inputs', () => {
  assert.deepEqual(comparePinnedInputs(fixture(), fixture()), [])
})

test('rejectsWrongEngineInput names the changed engine commit', () => {
  const actual = fixture()
  actual.engine.kwRevision = '0'.repeat(40)
  const differences = comparePinnedInputs(actual, fixture())
  assert.equal(differences.length, 1)
  assert.equal(differences[0].field, 'engine.kwRevision')
  assert.match(differences[0].message, /engine\.kwRevision/)
})

test('rejectsWrongEngineInput names a changed patch and extracted module', () => {
  const changedPatch = fixture()
  changedPatch.engine.patches[2].patchId = 'changed-patch-id'
  const patchDiffs = comparePinnedInputs(changedPatch, fixture())
  assert.deepEqual(patchDiffs.map(item => item.field), ['engine.patches'])
  assert.match(patchDiffs[0].message, /engine\.patches\[2\]\.patchId/)

  const changedModule = fixture()
  changedModule.engine.upstreamModules[1].sha256 = '0'.repeat(64)
  const moduleDiffs = comparePinnedInputs(changedModule, fixture())
  assert.deepEqual(moduleDiffs.map(item => item.field), ['engine.upstreamModules'])
  assert.match(moduleDiffs[0].message, /engine\.upstreamModules\[1\]\.sha256/)
})

test('rejectsWrongEngineInput names a changed native architecture and artifact digest', () => {
  const changedArchitecture = fixture()
  changedArchitecture.win32.native[0].architecture = 'arm64'
  const architectureDiffs = comparePinnedInputs(changedArchitecture, fixture())
  assert.deepEqual(architectureDiffs.map(item => item.field), ['win32.native'])
  assert.match(architectureDiffs[0].message, /win32\.native\[0\]\.architecture/)

  const changedArtifact = fixture()
  changedArtifact.artifact.sha256 = '0'.repeat(64)
  const artifactDiffs = comparePinnedInputs(changedArtifact, fixture())
  assert.deepEqual(artifactDiffs.map(item => item.field), ['artifact.sha256'])
  assert.match(artifactDiffs[0].message, /artifact\.sha256/)
})

test('parsePeMachine reads x64 PE headers and rejects non-PE bytes', () => {
  const pe = Buffer.alloc(128)
  pe.write('MZ', 0)
  pe.writeUInt32LE(64, 0x3c)
  pe.write('PE\0\0', 64)
  pe.writeUInt16LE(0x8664, 68)
  assert.equal(parsePeMachine(pe), 'x64')

  const arm = Buffer.from(pe)
  arm.writeUInt16LE(0xaa64, 68)
  assert.equal(parsePeMachine(arm), 'arm64')
  assert.throws(() => parsePeMachine(Buffer.from('not a PE file')), /PE/)
})

test('formatOfficeInputReport exposes every T01 evidence category', () => {
  const report = formatOfficeInputReport(fixture())
  for (const text of ['zx-office@0.29.53', 'engine.c5fe4804f1f54c0a79defd3c9160983946ee7359', 'patches=5', 'upstreamModules=2', 'architecture=x64', 'dist/LICENSE', 'artifact.ebc2d5a7b03c991645f383605f1af36b41f64ddd4fecc5f9d9aa043808381bd1']) {
    assert.ok(report.includes(text), `missing ${text}`)
  }
})
