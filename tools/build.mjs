// makes dist/: one small page, one script, one font
import esbuild from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), D = path.join(ROOT, 'dist'); process.chdir(ROOT);
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')); fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D);
const r = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: 'dist/game.js', legalComments: 'none', define: { VERSION: JSON.stringify(pkg.version) }, banner: { js: '/*! Optimum Sim. GPL-3.0, see LICENSE and SOURCE.txt. Contains three.js (MIT). */' } });
if (r.errors.length) process.exit(1);
for (const f of fs.readdirSync('assets')) fs.copyFileSync('assets/' + f, 'dist/' + f);
fs.writeFileSync('dist/index.html', fs.readFileSync('src/index.html', 'utf8').replaceAll('{V}', pkg.version));
for (const f of ['LICENSE', 'COPYING']) fs.copyFileSync(f, 'dist/' + f + '.txt');
console.log('dist/game.js', (fs.statSync('dist/game.js').size / 1024).toFixed(0) + ' KB');
