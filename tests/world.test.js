/**
 * The living kingdom: the 3D fort fills the screen, the parts of the page are rooms. The same numbers, the same forms as on the simple page.
 * The pictures are drawn without a graphics card here, so these tests are few and take their time. Everything in here is invented.
 */
'use strict';
const { describe, it, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { PATIENCE, closeBrowser } = require('./browser.js'), { cloud } = require('./cloud.js');
const { rs, until: soon, shows, toast, server, healthy, app, fill, press, formGone } = require('./steps.js'), until = (what, f, ms = PATIENCE * 5) => soon(what, f, ms);

/* the light version of the engine: this computer has no graphics card */
const LIGHT = "Object.defineProperty(navigator, 'hardwareConcurrency', { value: 1 });", world = (name, opt, f) => app(name, { view: 'world', init: LIGHT, more: true, scale: 1, ...opt }, (t, g) => { t.page.setDefaultTimeout(PATIENCE * 5); return f(t, g); });
/** Presses something that moves, or that goes away by itself after a while. The test tool would wait until it stands still, which never happens on a slow machine. */
const now = (t, what) => t.app.evaluate(q => { const e = document.querySelector(q); if (e) e.click(); }, what);
const awake = t => t.app.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: PATIENCE * 6 });
const left = async g => (await server(g)).months['2026-12'].c.left, room = (t, id) => t.$(`#room #${id}`), close = async t => { await t.$('#room [data-act="shut"]').click(); await until('the room to close', () => t.app.evaluate(() => document.querySelector('#room').hidden)); };
const PARTS = { hall: ['secHall', 'secAch', 'secMap'], quests: ['secQuests'], money: ['secPay', 'secKinds', 'secSplit', 'secTrend', 'secPeople'], treasury: ['secWorth', 'secTreasure'], war: ['secArmies', 'secTimeline', 'secBills'], menu: ['secMenu'] };
/** Opens every room and every part of it. */
async function everyRoom(t, look) {
  for (const r in PARTS) for (const id of PARTS[r]) {
    await t.app.evaluate(([r, id]) => { const b = document.createElement('button'); b.dataset.act = r === 'menu' ? 'room' : 'go'; b.dataset.arg = r === 'menu' ? 'menu' : id; document.body.appendChild(b); b.click(); b.remove(); }, [r, id]); await room(t, id).waitFor(); await look(id);
  }
}

describe('the living kingdom', { concurrency: 2 }, () => {
  after(closeBrowser);

  world('the numbers over the fort are your numbers', {}, async (t, g) => {
    await t.enter(); await awake(t); const l = rs(await left(g)); assert.match(await t.text('#secTop'), /December 2026/); assert.ok((await t.text('#secTop')).includes(l + ' left')); assert.equal(await t.$('.sign[data-arg="vault"]').getAttribute('aria-label'), `Vault: ${l}`);
    assert.ok(await t.count('.sign[data-arg="camp"]') >= 3); assert.match(await t.app.locator('#kingdomSays').textContent(), /enemy camps/); assert.equal(await t.count('.scene'), 0, 'the drawn kingdom is not there too');
    await t.$('.sign.on[data-arg="treasury"]').click(); await room(t, 'secWorth').waitFor(); assert.ok((await t.text('#secWorth')).includes(rs((await server(g)).treasury.net)));
  });

  for (const size of ['phone', 'small', 'tablet', 'mac']) world(`every room fits: ${size}`, { size }, async t => {
    const small = () => t.app.evaluate(() => [...document.querySelectorAll('button, a, input, select, [role="slider"]')].filter(x => x.offsetParent && !x.disabled && getComputedStyle(x).visibility !== 'hidden').map(x => { const r = (x.closest('label') || x).getBoundingClientRect(); return [Math.round(Math.max(r.width, r.height)), Math.round(Math.min(r.width, r.height)), x.outerHTML.slice(0, 90)]; }).filter(x => x[0] < 40 || x[1] < 32));
    assert.deepEqual(await small(), [], 'PIN'); await t.enter(); await healthy(t, 'fort'); assert.deepEqual(await small(), [], 'fort');
    await everyRoom(t, async id => { await healthy(t, id); assert.deepEqual(await small(), [], id); }); assert.ok(await t.app.evaluate(() => { const r = document.querySelector('#room').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }));
  });

  world('one line, a form, and the room keeps its place', {}, async (t, g) => {
    await t.enter(); const was = await left(g); await t.$('[data-quick]').fill('tea 20'); await shows(t, '#quickHint', '₹20'); await t.$('#quick button').click(); await toast(t, '₹20 added'); await until('the new number', async () => (await t.text('#secTop')).includes(rs(was - 20) + ' left')); assert.equal(await t.$('[data-quick]').inputValue(), '');
    await t.$('#bnav [data-arg="secPay"]').click(); await shows(t, '#secPay .pay', 'tea'); await t.$('#room [data-arg="secKinds"]').click(); await t.$('#secKinds [data-act="cat"]').first().click(); await room(t, 'secPay').waitFor(); await close(t);
    await t.$('#bnav [data-act="add"]').click(); await fill(t, { a: '35', n: 'Samosa' }); await press(t, 'save'); await toast(t, '₹35 added'); await formGone(t); assert.ok((await t.text('#secTop')).includes(rs(was - 55) + ' left'));
  });

  world('time travel with the keyboard, and the room follows', { size: 'mac' }, async t => {
    await t.enter(); const rail = t.$('#times .rail'); await rail.focus(); await t.page.keyboard.press('ArrowUp'); await shows(t, '.mname', 'November 2026'); assert.match(await rail.getAttribute('aria-valuetext'), /^November 2026/); await t.page.keyboard.press('Home'); await shows(t, '.mname', 'August 2026'); await t.$('#bnav [data-arg="secQuests"]').click(); await shows(t, '#secQuests', 'Quests · August');
    await rail.focus(); await t.page.keyboard.press('End'); await shows(t, '#secQuests', 'Quests · December'); await t.page.keyboard.press('Escape'); await until('the room to close', () => t.app.evaluate(() => document.querySelector('#room').hidden));
    const b = await rail.boundingBox(); await t.page.mouse.move(b.x + 20, b.y + b.height - 2); await t.page.mouse.down(); await t.page.mouse.move(b.x + 20, b.y + 2, { steps: 4 }); await shows(t, '.mname', 'August 2026'); await t.page.mouse.up(); await until('the month to stay', async () => /August/.test(await t.text('#secTop')));
  });

  world('locking leaves nothing of you on the screen', {}, async (t, g) => {
    await t.enter(); await t.$('#bnav [data-arg="secWorth"]').click(); await room(t, 'secWorth').waitFor(); await t.away(6); await shows(t, '.lock h2', 'Enter your PIN'); assert.equal((await t.$('#app').innerHTML()).trim(), ''); assert.doesNotMatch(await t.app.evaluate(() => document.body.innerText), /₹/);
    await t.enter(); assert.ok((await t.text('#secTop')).includes(rs(await left(g))));
  });

  world('the simple page is one tap away, and back again', {}, async t => {
    await t.enter(); await t.$('.burger').click(); await t.$('[data-act="view"]').click(); await t.$('#secTop.hud').waitFor(); assert.equal(await t.count('#land'), 0); assert.equal(await t.app.evaluate(() => localStorage.getItem('bk-view')), 'plain'); await healthy(t, 'simple'); await t.$('[data-act="view"]').click(); await t.$('.lvl').waitFor(); await awake(t);
  });

  world('no 3D on this device: the simple page', { init: "const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === 'webgl2' ? null : get.call(this, k, ...a); };" }, async t => { await t.enter(); await t.$('#secTop.hud').waitFor(); assert.equal(await t.count('[data-act="view"]'), 0); });
  world('one 3D file gets lost on the way: it is asked for again', { init: LIGHT + "const get = window.fetch, lost = {}; window.lost = lost; window.fetch = (u, ...a) => { const f = (/(6d\\.webp|world\\.bin)/.exec(u) || [])[1]; if (f && (lost[f] = (lost[f] || 0) + 1) < 3) return f === 'world.bin' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(new Response('', { status: 403 })); return get(u, ...a); };" }, async t => { await awake(t); assert.deepEqual(await t.app.evaluate(() => window.lost), { '6d.webp': 3, 'world.bin': 3 }); await t.enter(); assert.ok(await t.count('.sign')); });
  world('the 3D files do not arrive: the simple page', { init: LIGHT + "const get = window.fetch; window.fetch = (u, ...a) => (/world\\.bin/.test(u) ? Promise.reject(new TypeError('Failed to fetch')) : get(u, ...a));" }, async t => { await t.enter(); await t.$('#secTop.hud').waitFor(); assert.ok(await t.count('#secPay .pay')); });
  world('the very first month', { g: () => cloud({ account: true }), size: 'small' }, async t => { await t.enter(); await shows(t, '#secTop', 'Start this month'); await healthy(t, 'empty'); await t.act('add').click(); await fill(t, { a: '50' }); await press(t, 'save'); await t.$('.lvl').waitFor(); assert.ok(await t.count('.sign')); });

  world('with moving pictures: the gate, a story, a film', { motion: true }, async t => {
    await awake(t); await t.enter(); await until('the flight to end', () => t.app.evaluate(() => !document.body.classList.contains('entering')), 60000); await t.$('.playbtn').click(); await shows(t, '#tale .tm', 'August 2026'); await now(t, '#tale .link'); await until('the story to stop', async () => !(await t.count('#tale'))); await shows(t, '.mname', 'December 2026');
    await t.$('.burger').click(); await t.$('#secMenu [data-act="edit"]').click(); await t.$('.ov .chips [data-do="add"][data-arg="bonus"]').click(); await t.$('.ov .egrp[data-t="bonus"] [data-f="n"]').last().fill('Festival bonus'); await t.$('.ov .egrp[data-t="bonus"] [data-f="a"]').last().fill('10000'); await press(t, 'save'); await shows(t, '.celebrate.film h3', 'December now has 3★'); await now(t, '.celebrate.film'); await until('the film to end', async () => !(await t.count('.celebrate')), 60000); await until('the signs to come back', () => t.app.evaluate(() => !document.body.classList.contains('film')));
    /* at rest: three times the same places, each time after five new pictures. On a slow machine half a second can pass without any */
    let last = '', same = 0; await until('the camera to rest', async () => { const was = last; last = await t.app.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise(ok => requestAnimationFrame(ok)); return [...document.querySelectorAll('.sign')].map(x => { const r = x.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)}`; }).join(' '); }); same = was === last && /[1-9]/.test(last) ? same + 1 : 0; await new Promise(ok => setTimeout(ok, 300)); return same >= 3; });
  });
});

describe('the files of the kingdom', () => {
  const pub = path.join(__dirname, '..', 'public'), dir = path.join(pub, 'world'), files = fs.readdirSync(dir).sort();
  it('their number in world.js is right, so no device keeps old ones', () => { const h = crypto.createHash('sha1'); files.forEach(f => h.update(f).update(fs.readFileSync(path.join(dir, f)))); assert.ok(fs.readFileSync(path.join(pub, 'world.js'), 'utf8').includes(`MADE = "?v=${h.digest('hex').slice(0, 8)}"`), 'run: python models/stamp.py'); });
  it('they are small enough for a phone', () => { const mb = files.reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0) / 1048576; assert.ok(mb < 7, `${mb.toFixed(1)} MB`); assert.ok(fs.statSync(path.join(pub, 'vendor', 'three.js')).size < 650000); });
});
