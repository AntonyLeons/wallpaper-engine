import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    modulePreload: false,
    rolldownOptions: { output: { format: 'iife' } },
  },
  plugins: [{
    name: 'offline-wallpaper',
    apply: 'build',
    transformIndexHtml(html) {
      // Chrome blocks external module scripts on file:// pages.
      return html.replace('<script type="module" crossorigin', '<script defer');
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'project.json', source: readFileSync('project.json') });
    },
  }],
});
