// Bundles the React page, Astryx CSS, fonts and art into dist/ (app.js + app.css).
import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';
await build({
  entryPoints: { app: 'src/renderer/app.jsx' },
  outdir: 'dist', bundle: true, format: 'esm', platform: 'browser', target: 'chrome140', sourcemap: true,
  jsx: 'automatic', define: { 'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production') },
  loader: { '.woff2': 'file', '.woff': 'file', '.png': 'file', '.jpg': 'file', '.js': 'jsx' },
  assetNames: 'assets/[name]-[hash]', logLevel: 'warning',
});
// Page sits beside the bundle so asset URLs resolve against dist/.
copyFileSync('src/renderer/index.html', 'dist/index.html');
console.log('built dist/index.html, dist/app.js, dist/app.css');
