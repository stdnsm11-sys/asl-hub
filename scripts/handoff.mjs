// Builds the handoff kit into handoff/:
//   asl-hub-ready-to-publish.zip  the built app; drag it onto Netlify to publish (no tools needed)
//   asl-hub-source.zip            the code, tests and notes (committed files only; no student data)
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { makeZip } from '../src/zip.js';

const run = (c) => execSync(c, { stdio: 'inherit' });
run('npm run build');
fs.mkdirSync('handoff', { recursive: true });

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else files.push({ name: path.relative('dist', p).split(path.sep).join('/'), data: fs.readFileSync(p) });
  }
})('dist');
for (const need of ['index.html', 'sw.js', 'version.json', '_headers']) {
  if (!files.some((f) => f.name === need)) throw new Error('Build is missing ' + need);
}
const zip = Buffer.from(await makeZip(files).arrayBuffer());
fs.writeFileSync('handoff/asl-hub-ready-to-publish.zip', zip);
run('git archive --format=zip --prefix=asl-hub/ -o handoff/asl-hub-source.zip HEAD');
const v = JSON.parse(fs.readFileSync('dist/version.json', 'utf8'));
console.log(`\nHandoff kit ready (build ${v.build || JSON.stringify(v)}):`);
for (const f of fs.readdirSync('handoff')) console.log(`  handoff/${f}  ${(fs.statSync('handoff/' + f).size / 1024).toFixed(0)} KB`);
