import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { embed, readProject } from './scripts/pack.mjs'

export default defineConfig({
  plugins: [
    vue(),
    viteSingleFile(),
    {
      name: 'inline-lineage-icon',
      transformIndexHtml() {
        // Vite treats an icon link in the source HTML as a separate asset.
        const svg = readFileSync(new URL('./src/assets/lineage.svg', import.meta.url), 'base64')
        return [{ tag: 'link', attrs: { id: 'lineage-icon', rel: 'icon', type: 'image/svg+xml', href: 'data:image/svg+xml;base64,' + svg } }]
      },
    },
    {
      name: 'local-dbt-sample',
      apply: 'serve',
      transformIndexHtml: html => embed(html, readProject('data')),
    },
  ],
  publicDir: false,
  build: {
    target: 'esnext',
    modulePreload: false,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 100000000,
    cssCodeSplit: false,
    outDir: 'dist',
    rollupOptions: {
      onLog(level, log, handler) {
        // This app is entirely client-side. React's server boundary hint is redundant.
        if (log.code === 'MODULE_LEVEL_DIRECTIVE' && log.message.includes('"use client"')) return
        handler(level, log)
      },
      output: {
        inlineDynamicImports: true
      }
    }
  }
})
