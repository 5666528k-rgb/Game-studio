// Makes the Windows program from the game's folder: runs tools/release.mjs, puts its files into Electron with desktop/main.js, and packs a ZIP. Works on Linux, without Wine.
// Usage: npm i esbuild @electron/packager in <libs>, then: node tools/windows.mjs <libs folder> <out folder>
// The version is the one players see: "v.0.1" in h1.logo of index.html becomes 0.1.0 in the program's properties.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const ELECTRON = '45.8.2', NAME = 'Autochess Battle for Dust'; // Windows allows no colon in a file's name. Saves lie in %APPDATA%\<NAME>: another name loses them
const [,, lib, outArg] = process.argv;
if (!lib || !outArg) { console.error('Usage: node tools/windows.mjs <libs folder> <out folder>'); process.exit(1); }
const game = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.resolve(outArg), src = path.join(out, 'app');
const shown = /<h1 class="logo">.*?v\.(\d+(?:\.\d+)*)/.exec(fs.readFileSync(path.join(game, 'index.html'), 'utf8'));
if (!shown) throw new Error('No version in h1.logo of index.html');
const version = [...shown[1].split('.'), 0, 0].slice(0, 3).join('.');
execFileSync(process.execPath, [path.join(game, 'tools', 'release.mjs'), lib, out], { stdio: 'inherit' });
fs.rmSync(src, { recursive: true, force: true }); fs.cpSync(path.join(out, 'web'), path.join(src, 'web'), { recursive: true });
for (const f of ['main.js', 'icon.png']) fs.copyFileSync(path.join(game, 'desktop', f), path.join(src, f));
fs.writeFileSync(path.join(src, 'package.json'), JSON.stringify({ name: 'autochess-battle-for-dust', productName: NAME, version, main: 'main.js' }));
const { packager } = await import(pathToFileURL(createRequire(path.resolve(lib) + '/').resolve('@electron/packager')).href);
const [dir] = await packager({ dir: src, out, name: NAME, platform: 'win32', arch: 'x64', electronVersion: ELECTRON, icon: path.join(game, 'desktop', 'icon.ico'), asar: true, overwrite: true, prune: false,
  appVersion: version, win32metadata: { CompanyName: 'Kuanysh Serikbayev', FileDescription: 'Autochess: Battle for Dust', ProductName: 'Autochess: Battle for Dust' } });
// Only the two languages of the game; the rest of Chromium's texts are 40 MB nobody sees.
for (const f of fs.readdirSync(path.join(dir, 'locales'))) if (!/^(ru|en-US)\.pak$/.test(f)) fs.rmSync(path.join(dir, 'locales', f));
fs.copyFileSync(path.join(src, 'web', 'LICENSES.txt'), path.join(dir, 'LICENSES.game.txt'));
const folder = path.join(out, NAME), zip = path.join(out, `Autochess-Battle-for-Dust-v${shown[1]}-windows.zip`);
fs.rmSync(folder, { recursive: true, force: true }); fs.renameSync(dir, folder); fs.rmSync(zip, { force: true });
execFileSync('zip', ['-q', '-r', '-9', zip, NAME], { cwd: out });
console.log(`Windows ${version}: ${zip}, ${(fs.statSync(zip).size / 1e6).toFixed(1)} MB`);
