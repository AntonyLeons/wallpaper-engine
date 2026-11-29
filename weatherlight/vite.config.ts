import { copyFileSync } from 'node:fs';
import type { UserConfig } from 'vite';

export default {
  base: './',
  build: { outDir: 'dist', emptyOutDir: true, modulePreload: false, assetsInlineLimit: 300_000 },
  plugins: [{
    name: 'wallpaper-file-entry',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = bundle['index.html'];
      if (entry?.type !== 'asset') throw new Error('Missing wallpaper entry.');
      // Local Chrome pages cannot load external ES modules over file://.
      entry.source = String(entry.source).replace(
        /<script\b[^>]*src="\.\/([^"]+)"[^>]*><\/script>/,
        (_tag, file: string) => {
          const script = bundle[file];
          if (script?.type !== 'chunk' || script.imports.length || script.dynamicImports.length) {
            throw new Error('Weatherlight requires a single standalone entry script.');
          }
          delete bundle[file];
          return `<script type="module">${script.code.replace(/<\/script/gi, '<\\/script')}</script>`;
        },
      );
    },
    writeBundle() {
      copyFileSync(new URL('./project.json', import.meta.url), new URL('./dist/project.json', import.meta.url));
    },
  }],
} satisfies UserConfig;
