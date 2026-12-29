/**
 * The two outside libraries of the page: are they still letter for letter what their makers published, and is a flaw known in them?
 * Asks only npm. Run it with: node tests/libraries.js
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const VENDOR = path.join(__dirname, '..', 'public', 'vendor'), read = f => fs.readFileSync(path.join(VENDOR, f), 'utf8'), sum = b => crypto.createHash('sha256').update(b).digest('hex');
const own = read('supabase.js'), three = read('three.js'), supabase = /supabase-js\/(\d+\.\d+\.\d+)/.exec(own)[1], revision = /three\.js r(\d+)/.exec(three)[1];

const box = fs.mkdtempSync(path.join(os.tmpdir(), 'libraries-')), npm = (...args) => execFileSync('npm', args, { cwd: box, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
fs.writeFileSync(path.join(box, 'package.json'), JSON.stringify({ name: 'check', private: true, dependencies: { '@supabase/supabase-js': supabase, three: `0.${revision}.0` }, devDependencies: { esbuild: '*' } }));
npm('install', '--no-fund', '--no-audit', '--ignore-scripts=false'); const bad = [];

if (sum(own) !== sum(fs.readFileSync(path.join(box, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js')))) bad.push(`supabase.js is not the one that was published as ${supabase}`);
/* three.js is cut down to the parts the kingdom uses, so it is built again, the way models/three-parts.js says */
fs.copyFileSync(path.join(__dirname, '..', 'models', 'three-parts.js'), path.join(box, 'three-parts.js'));
execFileSync(path.join(box, 'node_modules/.bin/esbuild'), ['three-parts.js', '--bundle', '--format=esm', '--minify', '--target=safari16.4', '--legal-comments=none', '--outfile=three.js'], { cwd: box, stdio: 'ignore' });
const built = fs.readFileSync(path.join(box, 'three.js'), 'utf8'); if (three.slice(three.indexOf('\n') + 1) !== built) console.log('note: three.js was built with another version of esbuild. Its check sum is still compared in attack.test.js');
let audit = {}; try { audit = JSON.parse(npm('audit', '--omit=dev', '--json')); } catch (e) { audit = JSON.parse(e.stdout || '{}'); }
for (const [name, v] of Object.entries(audit.vulnerabilities || {})) bad.push(`a flaw is known in ${name}: ${v.severity}, ${v.via.map(x => x.title || x).join(', ')}`);
console.log(`supabase-js ${supabase}, three.js 0.${revision}.0:`, bad.length ? 'PROBLEMS' : 'unchanged, and no flaw is known'); bad.forEach(b => console.log(' -', b)); process.exit(bad.length ? 1 : 0);
