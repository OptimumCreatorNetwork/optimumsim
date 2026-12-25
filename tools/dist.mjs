// builds and packs the game: node tools/dist.mjs [folder for the zip]
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.resolve(process.argv[2] || ROOT); process.chdir(ROOT); await import('./build.mjs');
const v = JSON.parse(fs.readFileSync('package.json', 'utf8')).version; let c = 'main'; try { c = execSync('git rev-parse HEAD').toString().trim(); } catch {}
fs.writeFileSync('dist/SOURCE.txt', `Optimum Sim ${v}

A 3D city builder by Optimum Creator Network. Free software under the GNU General Public License version 3, with
additional terms (see LICENSE.txt and COPYING.txt). There is no warranty.

Complete source code for this build:
  https://github.com/OptimumCreatorNetwork/optimumsim/tree/${c}

Credits
  This is a modified version of 3d.city by lo-th (https://github.com/lo-th/3d.city). Its city simulation is
  micropolisJS by Graeme McCutcheon (https://github.com/graememcc/micropolisJS), adapted from Micropolis by
  Electronic Arts Inc. and Don Hopkins. The simulation has been changed; the 3D view, controls, line building and
  gift actions are new.
  Not made, approved or supported by Electronic Arts.
  3D drawing: three.js, copyright its authors, MIT License (THREE-LICENSE.txt).
  Text: Barlow Semi Condensed by The Barlow Project Authors, SIL Open Font License 1.1 (OFL.txt).
`);
fs.copyFileSync('node_modules/three/LICENSE', 'dist/THREE-LICENSE.txt');
const zip = path.join(out, `optimum-sim-${v}.zip`); fs.mkdirSync(out, { recursive: true }); fs.rmSync(zip, { force: true }); execSync(`cd dist && zip -qr "${zip}" .`); console.log(zip, (fs.statSync(zip).size / 1024).toFixed(0) + ' KB');
