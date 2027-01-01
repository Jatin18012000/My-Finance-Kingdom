#!/usr/bin/env node
/**
 * Starts My Finance Kingdom on this computer. Nothing has to be installed besides Node.js.
 *   node start.js            opens it in your browser
 *   node start.js ipad       also for your iPad and your phone, in the same Wi-Fi. A new one shows a number, and you type it here
 *   node start.js new-pin    forgot the PIN? Your numbers stay, and you choose a new one
 *   node start.js help       everything else
 * npm start, npm run ipad and npm run new-pin do the same.
 * Your numbers lie in the folder my-kingdom-data in your home folder, apart from the program.
 */
'use strict';
const say = (...lines) => console.log(lines.join('\n'));
if (+process.versions.node.split('.')[0] < 20) { say('', `  Your Node.js is version ${process.versions.node}. My Finance Kingdom needs version 20 or newer.`, '  Get the version marked "LTS" from https://nodejs.org, install it, open a new terminal and try again.', ''); process.exit(1); }
const path = require('path'), os = require('os'), { spawn } = require('child_process'), { createServer, keeper, addresses } = require('./home/server.js');

const words = process.argv.slice(2), has = name => words.includes('--' + name) || words.includes(name), val = name => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : ''; };
if (has('help') || words.some((w, i) => !/^(--)?(ipad|wifi|new-pin|no-open|help|port|folder)$/.test(w) && !/^--(port|folder)$/.test(words[i - 1] || ''))) { say('', '  node start.js                        starts My Finance Kingdom and opens it in your browser', '  node start.js ipad                   also for your iPad and your phone, in the same Wi-Fi', '  node start.js new-pin                forgot the PIN? Your numbers stay, and you choose a new one', '', '  --port 5000                          another number in the address', '  --folder "/another/place"            keeps your numbers in another folder', '  --no-open                            does not open the browser', '', '  All instructions: docs/INSTALL.md', ''); process.exit(has('help') ? 0 : 1); }
const wifi = has('ipad') || has('wifi'), folder = path.resolve(val('folder') || process.env.KINGDOM_FOLDER || path.join(os.homedir(), 'my-kingdom-data')), first = +(val('port') || process.env.PORT || 4100);

/* Is it running already? Two at a time would write into the same file. */
const running = async port => { try { const r = await fetch(`http://127.0.0.1:${port}/api/home`, { signal: AbortSignal.timeout(1500) }), a = await r.json(); return a.app === 'my-finance-kingdom' ? a : null; } catch (e) { return null; } };
function openPage(url) { if (has('no-open')) return; const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]]; try { spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch (e) { /* then you open it yourself */ } }
const listen = (server, port) => new Promise((ok, no) => { server.once('error', no); server.listen(port, wifi ? '0.0.0.0' : '127.0.0.1', () => { server.removeListener('error', no); ok(); }); });

(async () => {
  for (let p = first; p < first + 5; p++) { const a = await running(p); if (a && a.folder === folder) { if (has('new-pin')) { say('', '  My Finance Kingdom is running. Stop it first with Ctrl + C in its window, then try again.', ''); process.exit(1); } say('', `  My Finance Kingdom is running already: http://localhost:${p}`, wifi ? '  To open it for your iPad, stop it first with Ctrl + C in its window, then type: node start.js ipad' : '', ''); openPage(`http://localhost:${p}`); return; } }
  if (has('new-pin')) { const k = keeper(folder); if (!k.box.pin) say('', '  There is no PIN yet. Start with: node start.js', ''); else { k.keep({ pin: null }); say('', '  The old PIN is gone. Your numbers are still there.', '  Start again with "node start.js" and choose a new PIN.', ''); } return; }
  const { server, home: kingdom } = createServer({ folder, wifi }); let port = first;
  for (;; port++) { try { await listen(server, port); break; } catch (e) { if (e.code !== 'EADDRINUSE' || port > first + 20) throw e; } }
  const home = `http://localhost:${port}`, name = os.hostname().toLowerCase(), others = wifi ? [...(process.platform === 'darwin' && /\.local$/.test(name) ? [name] : []) /* on a Mac this one never changes */, ...addresses()].map(a => `http://${a}:${port}`) : [];
  say('', '  🏰  My Finance Kingdom is running', '', `      On this computer     ${home}`, ...(wifi ? (others.length ? others.map((a, i) => `      ${i ? '                ' : 'On iPad and phone'}    ${a}`) : ['      No Wi-Fi was found. Connect this computer to your Wi-Fi and start again.']) : ['      On iPad and phone    stop it, then type: node start.js ipad']),
    `      Your numbers         ${folder}`, '', '      Keep this window open while you use it. To stop: press Ctrl + C', ...(wifi ? ['      A new device shows a number and waits until you allow it here. Use it at home, not in a café.'] : []), '');
  if (wifi) {
    kingdom.onAsk = d => say('', `  🛡️  ${d.name} (${d.ip}) wants to open your kingdom.`, '      Is that you? Then type the number that it shows, and press Enter.', '');
    require('readline').createInterface({ input: process.stdin, terminal: false }).on('line', line => { const n = line.trim(), name = n && kingdom.letIn(n); if (n) say(name ? `      ✓ ${name} may come in now.` : '      No device is waiting with that number.', ''); });
  }
  openPage(home); const stop = () => { server.close(); if (server.closeAllConnections) server.closeAllConnections(); say('', '  Stopped. Your numbers are saved.', ''); process.exit(0); }; process.on('SIGINT', stop); process.on('SIGTERM', stop);
})().catch(e => { say('', '  My Finance Kingdom could not start: ' + e.message, e.code === 'EACCES' ? `  It may not write into ${folder}. Choose another place: node start.js --folder "${path.join(os.homedir(), 'my-other-folder')}"` : '', ''); process.exit(1); });
