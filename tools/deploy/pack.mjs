/* Make a server release package (deploy/README.md): builds the web game and the server, then writes
   release/yuling-<version>-<yyyymmdd-hhmm>.tar.gz holding
     web/     the built game (dist/), served by Nginx under /game/
     server/  the server bundle (dist-server/), Node only, no node_modules
     deploy/  install.sh, rollback.sh, the services, the Nginx snippet, the backup script, server.env.example
   Usage: npm run deploy:pack            (add -- --skip-build to pack what is already built) */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const run = (cmd) => { console.log(`\n> ${cmd}`); execSync(cmd, { stdio: 'inherit', env: { ...process.env, VITE_API: '', VITE_API_BASE: '' } }); };
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const d = new Date(), pad = (n) => String(n).padStart(2, '0');
const name = `yuling-${version}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;

if (!process.argv.includes('--skip-build')) {
  run('npm run build');          // content tables, typecheck, dist/
  run('npm run server:build');   // dist-server/
}
for (const need of ['dist/index.html', 'dist/content/manifest.json', 'dist-server/main.js'])
  if (!existsSync(join(root, need))) throw new Error(`missing ${need}: build first`);

const stage = join(root, 'release', name);
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(join(root, 'dist'), join(stage, 'web'), { recursive: true });
cpSync(join(root, 'dist-server'), join(stage, 'server'), { recursive: true });
// the bundle is ES modules; in the repo the root package.json says so, on the server this one does
writeFileSync(join(stage, 'server', 'package.json'), JSON.stringify({ name: 'yuling-server', version, private: true, type: 'module' }, null, 2) + '\n');
cpSync(join(root, 'deploy'), join(stage, 'deploy'), { recursive: true, filter: (p) => !p.endsWith('.md') || p.endsWith('README.md') });

const tarball = join(root, 'release', `${name}.tar.gz`);
// Windows 10+ and every Linux have tar; -C keeps the paths inside the package relative (<name>/web/...)
execSync(`tar -czf "${name}.tar.gz" "${name}"`, { cwd: join(root, 'release'), stdio: 'inherit' });
rmSync(stage, { recursive: true, force: true });
// install.sh also sits beside the package, so the first upload needs no unpacking by hand
cpSync(join(root, 'deploy', 'install.sh'), join(root, 'release', 'install.sh'));
console.log(`\npackage: ${tarball} (${Math.round(statSync(tarball).size / 1048576)} MB)`);
console.log(`upload it and release/install.sh to the server, then: sudo bash install.sh ${name}.tar.gz   (deploy/README.md)`);
