// Transform the pinned Word sources in memory. A changed upstream hook must
// fail the build so we can review and retire the corresponding adaptation.
export function withWordPagination(file, source, replace) {
  if (file.endsWith('/apps/docs/src/renderer/styles.css')) {
    for (const lead of ['.page-break-lead', '.page-break-lead-trim']) {
      // The subject already matches lead. Repeat it at zero specificity to
      // narrow style invalidation without requiring an editor ancestor in print.
      source = replace(source, lead + ':not(.measuring-natural *) {',
        lead + ':not(.measuring-natural :where(' + lead + ')) {')
    }
  }
  if (file.endsWith('/apps/docs/src/renderer/App.tsx')) {
    const ready = '    const onFontsChanged = (reprobeHf: boolean) => {\n'
    source = replace(source, ready + '      bumpLineSampleFontEpoch()', ready +
      '      if (disposed) return\n' +
      '      const metricsSettled = takeSettledMetricFaces()\n' +
      '      if (!reprobeHf && !metricsSettled) return\n' +
      '      bumpLineSampleFontEpoch()')
    source = replace(source, '      if (takeSettledMetricFaces()) {', '      if (metricsSettled) {')
  }
  return source
}
