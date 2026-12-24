import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
const { name } = JSON.parse(await readFile('package.json', 'utf8'))
await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  format: 'esm',
  platform: 'node',
  target: 'node24',
})
await build({
  entryPoints: ['src/client.tsx'],
  outfile: 'dist/client.js',
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  jsx: 'automatic',
  target: 'chrome86',
  external: ['react', 'react/jsx-runtime'],
  loader: { '.css': 'text', '.png':'dataurl' },
  banner: {
    js:
      'window.__ModuleLoader__.load({id:' +
      JSON.stringify(name) +
      ',factory:(require)=>{var module={exports:{}};var exports=module.exports;',
  },
  footer: { js: 'return module.exports;}});' },
})
