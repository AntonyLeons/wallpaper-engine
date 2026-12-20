export default {
  base: './',
  plugins: [{
    name: 'aetheris-local-assets',
    apply: 'build',
    // Chrome blocks module and CORS requests between local file URLs.
    transformIndexHtml: {
      order: 'post',
      handler(html: string) {
        return html.replace('<script type="module" crossorigin', '<script defer')
          .replace('<link rel="stylesheet" crossorigin', '<link rel="stylesheet"');
      },
    },
  }],
  build: {
    modulePreload: false,
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'oxc',
    rolldownOptions: {
      output: {
        format: 'iife',
      },
    },
  },
};
