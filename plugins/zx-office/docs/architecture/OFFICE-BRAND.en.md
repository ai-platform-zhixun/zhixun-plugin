# Zhixun branding in the document workbench

[中文](OFFICE-BRAND.md)

From 0.30.21 the Office home (P07) and editors (P08 through P10) use the same local `src/assets/brand.png`. It matches Desktop's `apps/desktop/resources/dce-harness/icon.png` byte for byte. The plugin builds and runs without loading images from a host checkout. Each professional home keeps its file type mark and name. The drawer keeps its blue folded corner.

K194 covers `brandIcon` in `src/home.tsx`. The old `src/assets/icon.png` is retired. Both panel builds call `verifyOfficeMark` in `scripts/build-client.mjs` to check the approved SHA256 and embedded image. Package verification reads both archives again. Historical pairs retain their registered digests.

K195 covers `brandPage` and `brandWordTitle` in `scripts/office-brand.mjs`. Full builds and page previews set titles in the generated copies. The titles are 智询文档, 智询表格, 智询演示 and 智询 for Word, Excel, PPT and the shell. Word shows the actual filename after opening a document. Missing or duplicate upstream titles stop the build. Document contents, model names, prompts and third-party notices stay intact.

## Upgrade checks

1. Run `node --test tests/office-brand.test.mjs` with Node 24 at the plugin root. Reject unrelated local images and missing or duplicate title markers.
2. On the Windows build machine with offline engine dependencies run `npm.cmd run pack:all` followed by `npm.cmd run verify:web`. Check the desktop, Web and engine artifacts together. Review the asset, digest and tests together for an approved rebrand.
3. RC2 K162 and K163 support only the frozen 0.30.0 archive. New releases carry their own mark. With an isolated candidate profile check the actual home image in both themes, each professional home and the return path. Replace only the verified preview executable and retain preview data.
4. No changes to permissions, workbench dependencies or host interfaces. Local preview acceptance does not certify deployment.
