// Makes the build for players from the game's folder: only the files the game loads, without comments, with the licences of other people's code, and a ZIP for itch.io, Game Jolt and the like.
// Usage: in a folder with esbuild installed as <libs>: node tools/release.mjs <libs folder> <out folder>
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const [,, lib, out] = process.argv, game = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), web = path.join(path.resolve(out), 'web');
if (!lib || !out) { console.error('Usage: node tools/release.mjs <libs folder> <out folder>'); process.exit(1); }
const { transformSync } = createRequire(path.resolve(lib) + '/')('esbuild');
fs.rmSync(web, { recursive: true, force: true }); fs.mkdirSync(web, { recursive: true });
// Names stay as they are: the scripts share them through the page.
const squeeze = (code, loader) => transformSync(code, { loader, minifyWhitespace: true, legalComments: 'none', charset: 'utf8', target: 'es2022' }).code;
const put = (rel, data) => { const f = path.join(web, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const DATA = /\.glb\.js$|^assets\/(skin|floor|sound|music|nav)\.js$|^vendor\//; // already packed
for (const dir of ['', 'assets', 'assets/cards', 'assets/ui', 'vendor']) for (const name of fs.readdirSync(path.join(game, dir))) {
  const rel = path.posix.join(dir, name), src = path.join(game, rel);
  if (!/\.(js|css|jpg|webp|html)$/.test(name) || /\.test\.js$/.test(name) || rel === 'vendor/colyseus.js') continue; // Colyseus is only for our own server
  if (name.endsWith('.js') && !DATA.test(rel)) put(rel, squeeze(fs.readFileSync(src, 'utf8'), 'js'));
  else if (name.endsWith('.css')) put(rel, squeeze(fs.readFileSync(src, 'utf8'), 'css'));
  else if (name === 'index.html') {
    put(rel, fs.readFileSync(src, 'utf8').replace(/<!--[\s\S]*?-->\n?/g, '').replace(/<meta name="claude:[^>]*>\n?/g, '')
      .replace(/<style>([\s\S]*?)<\/style>/g, (_, c) => '<style>' + squeeze(c, 'css') + '</style>').replace(/<script>([\s\S]*?)<\/script>/g, (_, c) => '<script>' + squeeze(c, 'js') + '</script>'));
  } else fs.copyFileSync(src, (fs.mkdirSync(path.dirname(path.join(web, rel)), { recursive: true }), path.join(web, rel)));
}
fs.copyFileSync(path.join(game, 'tools', 'licenses.txt'), path.join(web, 'LICENSES.txt'));
const files = fs.readdirSync(web, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => fs.statSync(path.join(e.parentPath, e.name)).size), zip = path.join(path.resolve(out), 'game-web.zip');
fs.rmSync(zip, { force: true }); execFileSync('zip', ['-q', '-r', '-9', zip, '.'], { cwd: web });
console.log(`${files.length} files, ${(files.reduce((a, b) => a + b) / 1e6).toFixed(1)} MB, largest ${(Math.max(...files) / 1e6).toFixed(1)} MB, zip ${(fs.statSync(zip).size / 1e6).toFixed(1)} MB`);
