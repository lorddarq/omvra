import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { sitePages, skillDownloads } from './site-pages'

export default defineConfig({
  // GitHub Pages will serve from /omvra/ path
  base: '/omvra/',
  root: './pages',
  build: {
    outDir: '../dist-pages',
    emptyOutDir: true,
    rollupOptions: {
      input: ['index.html', 'changelog/index.html', 'roadmap/index.html'].map(page => path.resolve(__dirname, page)),
    },
  },
  plugins: [
    sitePages(),
    skillDownloads(),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '../src'),
    },
  },
})
