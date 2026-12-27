/**
 * Vercel runs this before every deployment. It makes one of two apps out of the same files:
 *   without any values   everybody who opens the address keeps their numbers on their own device. This is the public website.
 *   with your values     your own private copy, joined to your own Supabase database, see docs/CLOUD.md.
 * With wrong values it stops and says what is wrong, so nothing half-finished goes online.
 */
'use strict';
const fs = require('fs'), path = require('path');
const { settings } = require('./settings.js');

const HEAD = '<!-- written by tools/build.js -->', PARTS = '<!-- supabase -->', HIDDEN = '<meta name="robots" content="noindex, nofollow">\n';
const TITLE = 'My Finance Kingdom', ABOUT = 'Your money as a living Indian fort. Save, and your palace grows. Pay off an EMI, and its war camp burns down. Free, and your numbers stay with you.';
const rule = where => `<meta http-equiv="Content-Security-Policy" content="connect-src 'self'${where}">`;
/* everything that was written between two marks before is replaced */
const between = (html, mark, words) => { const end = mark.replace('<!--', '<!-- end:'), old = html.indexOf(end); if (!html.includes(mark)) throw new Error('index.html has lost the line ' + mark); return html.slice(0, html.indexOf(mark)) + `${mark}\n${words}\n${end}` + html.slice(old >= 0 ? old + end.length : html.indexOf(mark) + mark.length); };

/** Your own copy: the page may talk to your database and to nothing else, and search engines stay out. */
const joined = (html, url) => between(between(html, HEAD, rule(` ${url} ${url.replace('https:', 'wss:')}`)), PARTS, '<script src="/vendor/supabase.js"></script>');
/** The public website: the page may talk to nobody but its own address, and a shared link shows a picture. */
const open = (html, site) => between(html, HEAD, [rule(''), ...(site ? [['og:type', 'website'], ['og:site_name', TITLE], ['og:title', `${TITLE}: your money as a living Indian fort`], ['og:description', ABOUT], ['og:url', `https://${site}/`], ['og:image', `https://${site}/social.jpg`], ['og:image:width', '1200'], ['og:image:height', '630']].map(([k, v]) => `<meta property="${k}" content="${v}">`).concat('<meta name="twitter:card" content="summary_large_image">') : [])].join('\n')).replace(HIDDEN, site ? '' : HIDDEN);

function build(env, folder, say = console.log) {
  const { url, key, none, problems } = settings(env), page = path.join(folder, 'index.html'), html = fs.readFileSync(page, 'utf8');
  if (none) { fs.writeFileSync(page, open(html, env.VERCEL_ENV === 'production' ? env.VERCEL_PROJECT_PRODUCTION_URL || '' : '')); say('No database: everybody who opens this address keeps their numbers on their own device. For your own copy on all your devices see docs/CLOUD.md.'); return false; }
  if (problems.length) throw new Error(['The app is not joined to your database yet:', ...problems.map(p => '  - ' + p), 'Change it in Vercel under Settings, Environment Variables. Then deploy again.'].join('\n'));
  fs.writeFileSync(path.join(folder, 'config.js'), `/* Written by tools/build.js. Both values are public by design: without your login and your PIN they open nothing. */\nwindow.KINGDOM = { url: ${JSON.stringify(url)}, key: ${JSON.stringify(key)} };\n`);
  fs.writeFileSync(page, joined(html, url)); say(`Joined to ${url}`); return true;
}

module.exports = { build, joined, open };
if (require.main === module) { try { build(process.env, path.join(__dirname, '..', 'public')); } catch (e) { console.error('\n' + e.message + '\n'); process.exit(1); } }
