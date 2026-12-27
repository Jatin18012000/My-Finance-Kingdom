/**
 * Vercel runs this before every deployment. It writes the address of your database into the page.
 * With no values at all the app shows the sample kingdom. With wrong values it stops and says what is wrong, so nothing half-finished goes online.
 */
'use strict';
const fs = require('fs'), path = require('path');
const { settings } = require('./settings.js');

const MARK = '<!-- your database, written by tools/build.js -->';

function build(env, folder, say = console.log) {
  const { url, key, none, problems } = settings(env);
  if (none) { say('No database yet, so the app shows the sample kingdom. To make it yours, add SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY. See GUIDE.md.'); return false; }
  if (problems.length) throw new Error(['The app is not joined to your database yet:', ...problems.map(p => '  - ' + p), 'Change it in Vercel under Settings, Environment Variables. Then deploy again.'].join('\n'));
  fs.writeFileSync(path.join(folder, 'config.js'), `/* Written by tools/build.js. Both values are public by design: without your login and your PIN they open nothing. */\nwindow.KINGDOM = { url: ${JSON.stringify(url)}, key: ${JSON.stringify(key)} };\n`);
  /* vercel.json lets the page talk to Supabase, this line narrows it down to your own project */
  const page = path.join(folder, 'index.html'), html = fs.readFileSync(page, 'utf8'), rule = `<meta http-equiv="Content-Security-Policy" content="connect-src 'self' ${url} ${url.replace('https:', 'wss:')}">`;
  if (!html.includes(MARK)) throw new Error('index.html has lost the line ' + MARK);
  fs.writeFileSync(page, html.replace(new RegExp(`${MARK}(\\n<meta http-equiv="Content-Security-Policy"[^\\n]*)?`), `${MARK}\n${rule}`));
  say(`Joined to ${url}`);
  return true;
}

module.exports = { build };
if (require.main === module) { try { build(process.env, path.join(__dirname, '..', 'public')); } catch (e) { console.error('\n' + e.message + '\n'); process.exit(1); } }
