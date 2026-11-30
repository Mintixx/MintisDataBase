import { defineConfig, type Plugin } from 'vite'
import electron from 'vite-plugin-electron'
import preact from '@preact/preset-vite'

const externals = ['electron', 'electron-updater', /^eml-lib(\/.*)?$/, /^node:/]
const nodeBuild = { outDir: 'dist-electron', emptyOutDir: false, rollupOptions: { external: externals } }

/** Dev server needs inline scripts for HMR; production keeps the strict CSP from index.html. */
const devCsp = (): Plugin => ({
  name: 'mintis-dev-csp',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
})

export default defineConfig({
  base: './',
  server: { port: 5174 },
  plugins: [
    preact(),
    devCsp(),
    electron([
      { entry: 'electron/main.ts', vite: { build: nodeBuild } },
      { entry: 'electron/workers/launch-worker.ts', vite: { build: nodeBuild } },
      { entry: 'electron/preload.ts', vite: { build: nodeBuild }, onstart: (o) => o.reload() }
    ])
  ]
})
