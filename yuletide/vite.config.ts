export default {
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: true,
    sourcemap: false,
    minify: 'oxc',
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
};
