/**
 * The safety page and everything around it: new devices that ask, the second key, messages, the PIN again, locked backups, earlier days, the eye and the cover.
 * The real page in a real browser, on the real database. Everything in here is invented.
 */
'use strict';
const { describe, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs');
const { login, AGENT } = require('./database.js'), { closeBrowser } = require('./browser.js'), { typeIn } = require('./sample.js'), Safe = require('../public/safe.js');
const { PIN, until, shows, toast, server, healthy, app, fill, press, formSays, formGone, again } = require('./steps.js');

const KEY = 'a1'.repeat(32), months = async g => (await g.open()).raw.months;
/** Somebody signs in with the right password on a Windows computer. */
async function stranger(g, more = {}) { const w = login(g.user, 0, { agent: AGENT.windows, ip: '203.0.113.50', ...more }); w.door = () => g.as(w, 'kingdom_door', { key: KEY }); w.number = (await w.door()).number; return w; }
const act = (t, what, arg = '') => t.app.evaluate(([what, arg]) => { const b = document.createElement('button'); b.dataset.act = what; b.dataset.arg = arg; document.body.appendChild(b); b.click(); b.remove(); }, [what, arg]);
const part = (t, id) => t.$(`.ov details[data-sec="${id}"] > summary`).click(), amounts = t => t.app.evaluate(() => (document.body.innerText.replace(/₹10? lakh/g, '').match(/₹\s?\d[\d,.]*[KL]?/g) || []));

describe('safety', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('a new device asks: the question comes by itself, a wrong number does not count, the right one lets it in', {}, async (t, g) => {
    await t.enter(); await until('the live line', () => g.joined); const w = await stranger(g); await shows(t, '.who', 'Windows, Chrome'); await shows(t, '.who', '203.0.113.50'); await healthy(t, 'asking');
    await press(t, 'yes'); await formSays(t, 'Type the two digits'); await fill(t, { number: String(w.number === 99 ? 98 : w.number + 1) }); await press(t, 'yes'); await again(t); await formSays(t, 'That is not the number'); assert.equal((await w.door()).ok, false);
    await fill(t, { number: String(w.number) }); await press(t, 'yes'); await toast(t, 'Windows, Chrome may come in'); await formGone(t); assert.equal((await w.door()).ok, true); assert.equal((await g.as(w, 'kingdom_unlock', { pin: PIN })).ok, true);
  });

  app('"That is not me" needs no PIN and ends that login at once', { size: 'mac' }, async (t, g) => {
    await t.enter(); await until('the live line', () => g.joined); const w = await stranger(g); await shows(t, '.who', 'Windows, Chrome'); await press(t, 'no'); await toast(t, 'It was not let in'); await formGone(t); assert.equal((await w.door()).out, true); await assert.rejects(g.as(w, 'kingdom_load'), /SIGNED_OUT/);
  });

  app('a question that you closed waits in the notices, and what happened is told until you say OK', { size: 'small' }, async (t, g) => {
    await t.enter(); await until('the live line', () => g.joined); await stranger(g); await shows(t, '.who', 'Windows, Chrome'); await press(t, 'close'); await formGone(t); await shows(t, '#secAdvice', 'Windows, Chrome wants to come in'); await t.act('ask').click(); await shows(t, '.who', 'Windows, Chrome'); await press(t, 'no'); await formGone(t);
    for (let i = 0; i < 5; i++) await g.ask('kingdom_unlock', { pin: '000001' }); await g.d.sql('update kingdom_private.pins set until = now() where owner = $1', [g.user]); await t.act('refresh').click(); await shows(t, '#secAdvice', 'Five wrong tries in a row'); await healthy(t, 'news'); await t.act('seen').click(); await until('the notice to go', async () => !(await t.app.locator('#secAdvice').innerText()).includes('Five wrong tries in a row'));
  });

  app('devices, the diary, "Throw out" and the red button', { size: 'mac' }, async (t, g) => {
    await t.enter(); const w = await stranger(g); await g.d.allow(w); await g.as(w, 'kingdom_unlock', { pin: PIN }); await typeIn(g, [['2026-12-21', 'Tea', 20, 'Daily', 'Food']]); await act(t, 'safety'); await shows(t, '.srow', 'PIN with 6 digits'); await healthy(t, 'safety');
    await part(t, 'devices'); await shows(t, '.dev', 'this one'); await part(t, 'diary'); await shows(t, '.drow', 'Saved something'); await shows(t, '.drow', 'Opened'); await part(t, 'days'); await healthy(t, 'safety, all open');
    const row = t.$('.dev', { hasText: 'Windows' }).filter({ hasText: 'Windows' }).locator('button'); await row.click(); await shows(t, '.dev button', 'Tap again'); await row.click(); await again(t); await toast(t, 'It is out'); await assert.rejects(g.as(w, 'kingdom_load'), /SIGNED_OUT/); assert.equal(await t.$('.dev').filter({ hasText: 'Windows' }).count(), 0); await shows(t, '.drow', 'Thrown out');
    await press(t, 'outall'); await shows(t, '.ov [data-do="outall"]', 'only this device stays'); await press(t, 'outall'); await toast(t, 'Only this device is left'); await assert.rejects(g.ask('kingdom_load'), /SIGNED_OUT/); assert.equal(await t.count('.dev'), 1); await press(t, 'close'); await formGone(t);
  });

  app('the second key: set up with a code, asked for from then on, and taken off again', { size: 'mac', tips: true }, async (t, g) => {
    await t.enter(); await shows(t, '#secAdvice', 'Set up your second key'); await t.act('secondkey').click(); await again(t); await shows(t, '.qr', 'JBSW Y3DP'); await healthy(t, 'second key'); assert.equal(await t.app.evaluate(() => document.querySelector('.qr img').naturalWidth > 0), true, 'the picture can be scanned');
    await press(t, 'done'); await formSays(t, 'Type the six digits'); await fill(t, { proof: '000 000' }); await press(t, 'done'); await formSays(t, 'That code is not right'); await fill(t, { proof: '314 159' }); await press(t, 'done'); await toast(t, 'Your second key is on'); await formGone(t);
    assert.deepEqual((await g.d.sql('select status::text s from auth.mfa_factors where user_id = $1', [g.user])).map(f => f.s), ['verified'], 'half-finished ones are gone'); await assert.rejects(g.ask('kingdom_load'), /SIGNED_OUT/, 'the others sign in again'); await until('the advice to go', async () => !(await t.app.locator('#secAdvice').innerText()).includes('second key'));
    await act(t, 'safety'); await shows(t, '.srow.yes', 'Second key'); await press(t, 'appoff'); await press(t, 'appoff'); await t.page.waitForTimeout(300); if (await t.count('.lockov')) await t.pin(); await toast(t, 'The second key is gone'); assert.deepEqual(await g.d.sql('select 1 from auth.mfa_factors where user_id = $1', [g.user]), []); await press(t, 'close');
  });

  const PHONE = `window.done = []; const sub = { unsubscribe: async () => { done.push('off'); return true; }, toJSON: () => ({ endpoint: 'https://web.push.apple.com/' + location.host + Math.floor(performance.now() * 1000), keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }) }, pm = { on: null, getSubscription: async () => pm.on, subscribe: async o => { done.push(o.applicationServerKey.length); return pm.on = sub; } };
    Object.defineProperty(window, 'Notification', { value: { requestPermission: async () => window.no ? 'denied' : 'granted' } }); window.PushManager = window.PushManager || function () {}; Object.defineProperty(navigator, 'serviceWorker', { value: { register: async u => { done.push(u); }, ready: Promise.resolve({ pushManager: pm }), getRegistration: async () => ({ pushManager: pm }) } });`;
  app('messages: turned on for this device, and off again', { init: PHONE }, async (t, g) => {
    await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); await act(t, 'safety'); await shows(t, '.srow', 'Messages'); await t.app.evaluate(() => { window.no = true; }); await press(t, 'phoneon'); await formSays(t, 'does not allow messages'); await t.app.evaluate(() => { window.no = false; }); await press(t, 'phoneon'); await toast(t, 'This device gets messages now');
    assert.deepEqual(await t.app.evaluate(() => window.done), ['/sw.js', 65]); const phones = () => g.d.sql('select endpoint from kingdom_private.phones where owner = $1', [g.user]); assert.match((await phones())[0].endpoint, /^https:\/\/web\.push\.apple\.com\//); await shows(t, '.srow.yes', 'Messages'); await press(t, 'phoneoff'); await toast(t, 'No more messages here'); assert.deepEqual(await phones(), []); await press(t, 'close');
  });

  app('something big asks for the PIN again. Without it nothing happens', { size: 'small' }, async (t, g) => {
    await t.enter(); await t.act('month', '2026-09').click(); await t.act('edit', '2026-09').click(); await press(t, 'wipe'); await press(t, 'wipe'); await shows(t, '.lockov h2', 'Your PIN once more'); await healthy(t, 'PIN again'); await t.$('.lockov [data-k="cancel"]').click(); await formSays(t, 'Nothing was changed.'); assert.ok((await months(g))['2026-09']);
    await press(t, 'wipe'); await t.page.waitForTimeout(300); if (!(await t.count('.lockov'))) await press(t, 'wipe'); await again(t, '000001'); await shows(t, '.lockov .err', 'Wrong PIN. 4 tries left.'); assert.ok((await months(g))['2026-09']); await t.pin(); await toast(t, 'September deleted'); assert.equal((await months(g))['2026-09'], undefined);
  });

  app('an earlier day comes back, and that can be undone', {}, async (t, g) => {
    await t.enter(); const before = (await g.open()).raw; await g.save({ months: { '2026-08': null }, gone: before.entries.map(e => e.id) }); await t.act('refresh').click(); await t.quiet(); await t.act('settings').click(); await t.$('details[data-sec="data"] summary').click(); await press(t, 'days'); await shows(t, '.day', 'Before a big change'); await healthy(t, 'earlier days');
    const row = t.$('.day').filter({ hasText: 'Before a big change' }).first().locator('button'); await row.click(); await row.click(); await again(t); await toast(t, 'That day is back'); const after = (await g.open()).raw; assert.deepEqual([after.months, after.entries, after.settings], [before.months, before.entries, before.settings]);
    assert.equal((await g.ask('kingdom_safety')).copies.filter(c => c.why === 'before').length, 2, 'what was there before going back is kept too'); while (await t.count('.ov')) await press(t, 'close');
  });

  app('the eye: no amount can be read any more, also after opening the app again, and forms save the right numbers', { more: true, size: 'mac' }, async (t, g) => {
    await t.enter(); assert.ok((await amounts(t)).length > 20); const before = (await g.open()).raw.settings; await t.act('veil').click(); await toast(t, 'All amounts are hidden'); assert.deepEqual(await amounts(t), []); await healthy(t, 'hidden');
    for (const what of ['report', 'year', 'find']) { await t.act(what).click().catch(() => {}); if (what === 'find') await fill(t, { q: 'home' }); await t.page.waitForTimeout(80); assert.deepEqual(await amounts(t), [], what); if (await t.count('.ov')) await press(t, 'close'); await formGone(t); }
    await t.act('settings').click(); await t.$('details[data-sec="goals"] summary').click(); assert.equal(await t.app.evaluate(() => getComputedStyle(document.querySelector('.ov [data-f="vaultTarget"]')).webkitTextSecurity), 'disc'); await fill(t, { dailyLimit: '7,500' }); await press(t, 'save'); await toast(t, 'Settings saved'); const after = (await g.open()).raw.settings;
    assert.deepEqual({ ...after, values: { ...after.values, dailyLimit: 0 }, worth: 0 }, { ...before, values: { ...before.values, dailyLimit: 0 }, worth: 0 }); assert.equal(after.values.dailyLimit, 7500); await t.page.reload(); await t.enter(); assert.deepEqual(await amounts(t), []); await t.act('veil').click(); await toast(t, 'Your amounts are back'); assert.ok((await amounts(t)).length > 20);
  });

  app('the cover lies over the app when you leave it', {}, async t => {
    await t.enter(); const covered = () => t.app.evaluate(() => { const c = document.querySelector('#cover'), top = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !c.hidden && c.contains(top); }); assert.equal(await covered(), false); await t.app.evaluate(() => window.dispatchEvent(new Event('blur'))); assert.equal(await covered(), true); await t.app.evaluate(() => window.dispatchEvent(new Event('focus'))); assert.equal(await covered(), false);
    await t.app.evaluate(() => window.dispatchEvent(new Event('blur'))); await t.page.touchscreen.tap(100, 300); assert.equal(await covered(), false, 'a tap takes it away too'); await t.app.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await covered(), true); await t.app.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await covered(), false);
  });

  app('a new password, from a device that is open: the others sign in again', {}, async (t, g) => {
    await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="app"] summary').click(); await press(t, 'word'); await again(t); await fill(t, { one: 'short', two: 'short' }); await press(t, 'save'); await formSays(t, 'At least 10 characters.'); await fill(t, { one: 'a brand new one', two: 'a brand new two' }); await press(t, 'save'); await formSays(t, 'The two passwords are different.');
    await fill(t, { one: 'password123', two: 'password123' }); await press(t, 'save'); await formSays(t, 'too easy to guess'); await fill(t, { one: 'a brand new one', two: 'a brand new one' }); await press(t, 'save'); await toast(t, 'Password changed'); assert.equal(g.password, 'a brand new one'); await assert.rejects(g.ask('kingdom_load'), /SIGNED_OUT/); await press(t, 'close'); await formGone(t);
  });

  app('advice about protection comes only while something is missing, and can be put away', { tips: true, size: 'mac' }, async (t, g) => {
    await t.enter(); await shows(t, '#secAdvice', 'Save a backup'); await healthy(t, 'advice'); await g.save({ settings: { saved: '2026-12-20' } }); await t.act('refresh').click(); await until('the backup advice to go', async () => !/backup file/.test(await t.app.locator('#secAdvice').innerText())); await g.save({ settings: { saved: '2026-11-01' } }); await t.act('refresh').click(); await shows(t, '#secAdvice', 'Time for a new backup file');
    await t.act('hide', 'app2').click(); await until('the advice to go', async () => !/second key/.test(await t.app.locator('#secAdvice').innerText())); await t.page.reload(); await t.enter(); assert.ok(!/second key/.test(await t.app.locator('#secAdvice').innerText()));
  });
});

describe('a locked backup file', () => {
  const { it } = require('node:test');
  it('opens only with its password, and notices every change', async () => {
    const words = JSON.stringify({ app: 'my-finance-kingdom', note: 'Müller ₹ 🏰' }), file = await Safe.lock(words, 'correct horse'); assert.ok(!file.includes('Müller')); assert.equal(Safe.isLocked(file), true); assert.equal(Safe.isLocked(words), false); assert.equal(await Safe.open(file, 'correct horse'), words);
    for (const bad of ['', 'Correct horse', 'correct horse ']) await assert.rejects(Safe.open(file, bad), /WRONG_KEY/, bad); const b = JSON.parse(file); assert.ok(b.rounds >= 600000);
    for (const [f, v] of [['data', b.data.replace(/^./, c => (c === 'A' ? 'B' : 'A'))], ['iv', b.iv.replace(/^./, c => (c === 'A' ? 'B' : 'A'))], ['salt', 'AAAA'], ['data', 'x'], ['rounds', 1]]) if (f !== 'rounds') await assert.rejects(Safe.open(JSON.stringify({ ...b, [f]: v }), 'correct horse'), /WRONG_KEY/, f); else assert.equal(await Safe.open(JSON.stringify({ ...b, [f]: v }), 'correct horse'), words, 'nobody can make guessing cheaper');
    assert.notEqual(JSON.parse(await Safe.lock(words, 'correct horse')).data, b.data, 'never the same file twice'); await assert.rejects(Safe.open('{}', 'x'), /NO_BACKUP/);
  });
});
