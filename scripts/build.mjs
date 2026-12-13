// Bundles the page (app code + the SDK's CommonJS renderer module) and its CSS/fonts into dist/.
import { build } from 'esbuild';

await build({
  entryPoints: { app: 'src/renderer/app.js', styles: 'src/renderer/styles/app.css' },
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'chrome140',
  sourcemap: true,
  loader: { '.woff2': 'file', '.woff': 'file' },
  assetNames: 'fonts/[name]-[hash]',
  logLevel: 'warning',
});
console.log('built dist/app.js, dist/styles.css');
