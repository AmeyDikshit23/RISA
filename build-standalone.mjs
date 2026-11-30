// Builds CampusFest-Growth-Center.html: one self-contained file (code, styles, libraries, data) that works by double-click.
// (function replacements avoid $& / $' expansion inside minified code)
// Usage: node build-standalone.mjs  (needs esbuild: npm i -D esbuild)
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const here = (p) => new URL(p, import.meta.url);
const js = (await build({ entryPoints: [here('./app.js').pathname], bundle: true, format: 'iife', write: false, minify: true, target: 'es2020' })).outputFiles[0].text;
const esc = (s) => s.replace(/<\/script/gi, '<\\/script');
let html = readFileSync(here('./index.html'), 'utf8');
html = html.replace('<script src="config.js"></script>', () => `<script>${readFileSync(here('./config.js'), 'utf8')}</script>`);
html = html.replace('<link rel="stylesheet" href="styles.css">', () => `<style>${readFileSync(here('./styles.css'), 'utf8')}</style>`);
html = html.replace('<script src="vendor/chart.umd.min.js"></script>', () => `<script>${esc(readFileSync(here('./vendor/chart.umd.min.js'), 'utf8'))}</script>`);
html = html.replace('<script src="vendor/xlsx.mini.min.js"></script>', () => `<script>${esc(readFileSync(here('./vendor/xlsx.mini.min.js'), 'utf8'))}</script>`);
html = html.replace('<script type="module" src="app.js"></script>', () => `<script>window.__SEED__=${readFileSync(here('./data/seed.packed.json'), 'utf8').replace(/</g, '\\u003c')};</script>\n<script>${esc(js)}</script>`);
writeFileSync(here('./CampusFest-Growth-Center.html'), html);
console.log('wrote CampusFest-Growth-Center.html', (html.length / 1e6).toFixed(2), 'MB');
