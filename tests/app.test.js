/**
 * Opening the app: login, PIN, locking, and two devices at the same time. The real page in a real browser, on the real database.
 * Everything in here is invented. Needs Playwright with Chromium, otherwise these tests are skipped.
 */
'use strict';
const { describe, after } = require('node:test'), assert = require('node:assert/strict');
const { cloud } = require('./cloud.js'), { login } = require('./database.js'), { closeBrowser } = require('./browser.js'), { sample, typeIn } = require('./sample.js');
const { rs, until, shows, toast, server, names, healthy, app, fill, press, formSays, formGone } = require('./steps.js');

const box = (t, f) => t.$(`.login [data-f="${f}"]`), go = t => t.$('.login button[type="submit"]').click(), says = (t, words) => shows(t, '.lock .err', words);
const signIn = async (t, email, password, code) => { await box(t, 'email').fill(email); await box(t, 'password').fill(password); if (code !== undefined) await box(t, 'code').fill(code); await go(t); };
const seen = async (t, g, k = '2026-12') => { const c = (await server(g)).months[k].c, top = await t.text('#secTop'); for (const word of [rs(c.inc), rs(c.exp), `${rs(c.left)} left`]) assert.ok(top.includes(word), `${word} is missing in: ${top}`); };

describe('login', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('the very first day: make the login with the setup code, choose a PIN, start', { login: false, g: () => cloud({ account: false }) }, async (t, g) => {
    await shows(t, '.login h2', 'My Finance Kingdom'); await healthy(t, 'login'); await t.$('[data-k="other"]').click(); await shows(t, '.login', 'Setup code'); await healthy(t, 'first login');
    await go(t); await says(t, 'Fill in every box.');
    await signIn(t, 'me@example', 'long enough 1', g.code); await says(t, 'Check the email address.');
    await signIn(t, 'Me@Example.com', 'short', g.code); await says(t, 'at least 10 characters');
    await signIn(t, 'me@example.com', 'long enough 1', 'WRONG-CODE'); await says(t, 'The setup code is not right'); assert.equal(g.user, null);
    await signIn(t, 'me@example.com', 'password123', g.code); await says(t, 'too easy to guess'); assert.equal(g.user, null);
    await signIn(t, 'me@example.com', 'long enough 1', 'abcd efgh jkmn'); await shows(t, '.lock h2', 'Choose a PIN');
    await t.pin('482193'); await shows(t, '.lock h2', 'Type it once more'); await t.pin('482194'); await says(t, 'Those two were different'); assert.equal(await t.text('.lock h2'), 'Choose a PIN');
    await t.enter(); await shows(t, '#secTop', 'Start this month with your salary'); assert.equal(await g.pinIs('482193'), true);
    assert.ok(!(await t.app.evaluate(() => JSON.stringify(localStorage))).includes('482193'), 'the PIN is not kept on the device');
  });

  app('a second device: email and password once, then only the PIN', { login: false, size: 'mac' }, async (t, g) => {
    await signIn(t, g.email, 'not the password'); await says(t, 'The email or the password is not right.');
    await signIn(t, g.email, g.password); await shows(t, '.lock h2', 'Enter your PIN'); assert.equal(await t.count('#secTop'), 0);
    await t.enter(); await seen(t, g);
    await t.page.reload(); await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); await seen(t, g);
  });

  app('PIN forgotten: a setup code from your own database opens the way to a new one, the password alone does not', { size: 'small' }, async (t, g) => {
    await t.$('[data-k="help"]').click(); await shows(t, '.lock h2', 'Forgot your PIN?'); await t.$('.how summary').click(); await shows(t, '.how .line', 'select kingdom_private.new_setup_code();'); await healthy(t, 'forgot');
    await t.$('.lock [data-k="pin"]').click(); await shows(t, '.lock h2', 'Enter your PIN'); await t.$('[data-k="help"]').click();
    await box(t, 'code').fill('AAAA-BBBB-CCCC'); await go(t); await says(t, 'The setup code is not right'); assert.deepEqual(await g.d.rpc('authenticated', login(g.user, 0), 'kingdom_create_pin', { pin: '905172' }), { ok: false, exists: true });
    await box(t, 'code').fill(g.code.toLowerCase()); await go(t); await shows(t, '.lock h2', 'Choose a PIN'); await t.enter('905172'); await seen(t, { ...g, open: () => g.open('905172') }); assert.equal(await g.pinIs('905172'), true);
  });

  app('password forgotten: a new setup code sets another one, and only for the same email', { login: false }, async (t, g) => {
    await t.$('[data-k="other"]').click(); await signIn(t, 'somebody@example.com', 'a new long one', g.code); await says(t, 'This app belongs to another email address.');
    await signIn(t, g.email, 'a new long one', g.code); await shows(t, '.lock h2', 'Enter your PIN'); assert.equal(g.password, 'a new long one'); await t.enter(); await seen(t, g);
  });
  app('password and PIN forgotten: one setup code is enough for both', { login: false }, async (t, g) => {
    await t.$('[data-k="other"]').click(); await signIn(t, g.email, 'a new long one', g.code); await shows(t, '.lock h2', 'Enter your PIN'); await t.$('[data-k="help"]').click(); await shows(t, '.lock h2', 'Choose a PIN'); await t.enter('905172'); assert.equal(await g.pinIs('905172'), true);
  });

  app('signing out leaves nothing behind on this device', {}, async (t, g) => {
    await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="app"] summary').click(); await press(t, 'out'); await shows(t, '.ov [data-do="out"]', 'Tap again to sign out'); await press(t, 'out');
    await shows(t, '.login', 'You do this once on this device'); assert.equal(await t.count('#secTop'), 0); assert.equal((await t.app.locator('#app').innerHTML()), '');
    assert.ok(!(await t.app.evaluate(() => Object.keys(localStorage))).some(k => /login/.test(k)));
    await t.page.reload(); await shows(t, '.login h2', 'My Finance Kingdom'); await signIn(t, g.email, g.password); await t.enter(); await seen(t, g);
  });

  app('the login was ended from outside: the numbers leave the screen', {}, async (t, g) => {
    await t.enter(); await g.end(); await t.act('refresh').click(); await shows(t, '.login h2', 'My Finance Kingdom'); assert.equal(await t.count('#secTop'), 0);
    await signIn(t, g.email, g.password); await t.enter(); await seen(t, g);
  });

  app('the login renews itself, also after a long night', {}, async (t, g) => {
    await t.enter(); await t.away(9 * 60); await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); await seen(t, g); assert.ok(names(t).includes('refresh_token'));
  });
});

describe('PIN and locking', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('wrong PINs are counted, five of them close the door for five minutes', {}, async (t, g) => {
    assert.equal(await t.text('.lock h2'), 'Enter your PIN');
    for (const left of ['4 tries left', '3 tries left', '2 tries left', '1 try left', 'Wait 5 minutes']) { await t.pin('111119'); await says(t, left); }
    await t.pin('482193'); await until('the right PIN to be refused', () => names(t).filter(n => n === 'kingdom_unlock').length === 6); await says(t, 'Too many wrong tries'); assert.equal(await t.count('#secTop'), 0);
    await g.tick(6); await t.enter(); assert.equal(await t.count('#secTop'), 1);
  });

  app('the PIN can be changed, and the app locked, from Settings', {}, async t => {
    await t.enter(); await t.act('settings').click();
    await t.$('details[data-sec="app"] summary').click(); await press(t, 'pin');
    await t.pin('111119'); await shows(t, '.lock h2', /^New PIN$/); await t.pin('905172'); await shows(t, '.lock h2', 'New PIN once more'); await t.pin('905172');
    await says(t, 'Wrong PIN. 4 tries left.');
    await t.pin('482193'); await shows(t, '.lock h2', /^New PIN$/); await t.pin('905172'); await shows(t, '.lock h2', 'New PIN once more'); await t.pin('905172');
    await toast(t, 'PIN changed');
    await press(t, 'lock'); await shows(t, '.lock h2', 'Enter your PIN'); assert.equal(await t.count('.ov'), 1);
    await t.pin('482193'); await says(t, 'Wrong PIN'); await t.enter('905172');
  });

  app('away for six minutes: the PIN comes back, nothing of the numbers is left in the page, and what you typed is still there', {}, async (t, g) => {
    await t.enter(); await t.act('add').click(); await fill(t, { a: '250', n: 'Tea stall' });
    await t.away(6); await shows(t, '.lock h2', 'Enter your PIN'); assert.doesNotMatch(await t.app.evaluate(() => document.body.innerHTML), /₹|Salary|Tea stall/); assert.equal(await t.count('.ov'), 1);
    await until('the door in the database', async () => !(await g.d.sql('select 1 from kingdom_private.doors where owner = $1 and session <> $2', [g.user, g.me.session_id])).length);
    await t.enter(); assert.equal(await t.$('.ov [data-f="a"]').inputValue(), '250');
    await press(t, 'save'); await toast(t, '₹250 added'); await formGone(t); assert.equal((await server(g)).entries['2026-12'].filter(e => e.n === 'Tea stall').length, 1);
  });

  app('a password instead of a PIN: from Settings, for every device, and back to six digits', {}, async (t, g) => {
    const W = 'four blue ducks fly'; await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="app"] summary').click(); await press(t, 'pin'); await t.pin(); await shows(t, '.lock h2', /^New PIN$/); await healthy(t, 'new PIN');
    for (const bad of ['123456', '777777', '121212']) { await t.pin(bad); await says(t, 'easy to guess'); } await t.$('.lock [data-k="word"]').click(); await shows(t, '.lock h2', /^New password$/); await healthy(t, 'new password');
    await t.word('short'); await says(t, 'at least 8 characters'); await t.word('password123'); await says(t, 'easy to guess'); await t.word(W); await shows(t, '.lock h2', 'New password once more'); await t.word(W + 's'); await says(t, 'Those two were different'); await t.word(W); await shows(t, '.lock h2', 'New password once more'); await t.word(W); await toast(t, 'Password changed'); assert.equal(await g.pinIs(W), true);
    await press(t, 'lock'); await shows(t, '.lock h2', 'Enter your password'); await healthy(t, 'password'); await t.word('four red ducks fly'); await says(t, 'Wrong password. 4 tries left.'); await t.word(W); await t.quiet(); await seen(t, { ...g, open: () => g.open(W) });
    assert.ok(!(await t.app.evaluate(() => JSON.stringify(localStorage))).includes('ducks'), 'the password is not kept on the device'); await t.page.reload(); await shows(t, '.lock h2', 'Enter your password'); await t.word(W); await t.quiet();
    await t.act('settings').click(); await t.$('details[data-sec="app"] summary').click(); await shows(t, '.ov [data-do="pin"]', 'Change password'); await press(t, 'pin'); await shows(t, '.lock h2', 'Your password now'); await t.word(W); await shows(t, '.lock h2', /^New PIN$/); await t.pin('905172'); await shows(t, '.lock h2', 'New PIN once more'); await t.pin('905172'); await toast(t, 'PIN changed'); assert.equal(await g.pinIs('905172'), true); await press(t, 'close'); await formGone(t);
  });

  app('a PIN with 4 digits from the first version still opens it, and the app offers a longer one', {}, async (t, g) => {
    await g.open(); await g.d.sql(`update kingdom_private.pins set hash = extensions.crypt('2468', extensions.gen_salt('bf', 8)), kind = '4' where owner = $1`, [g.user]); await t.page.reload(); await until('four places', async () => (await t.count('.dots i')) === 4); await healthy(t, 'four digits'); await t.pin('2468'); await t.quiet();
    await t.act('pin').click(); await shows(t, '.lock h2', 'Your PIN now'); await t.pin('2468'); await until('six places', async () => (await t.count('.dots i')) === 6); await t.pin('905172'); await shows(t, '.lock h2', 'New PIN once more'); await t.pin('905172'); await toast(t, 'PIN changed'); await until('the advice to go', async () => !(await t.count('[data-act="pin"]'))); assert.equal(await g.pinIs('905172'), true);
  });

  app('another device chose a password: this one asks for it, also when it still thinks of six digits', {}, async (t, g) => {
    await t.enter(); await g.open(); assert.deepEqual(await g.d.rpc('authenticated', g.me, 'kingdom_change_pin', { old_pin: '482193', new_pin: 'four blue ducks fly' }), { ok: true }); await t.act('refresh').click(); await shows(t, '.lock h2', 'Enter your password'); await t.word('four blue ducks fly'); await t.quiet();
  });

  app('a Mac window that stays in sight locks itself after ten minutes without use', { size: 'mac' }, async t => {
    await t.enter(); await t.page.clock.runFor(9 * 60000); await t.page.mouse.click(5, 5); await t.page.clock.runFor(9 * 60000); assert.equal(await t.count('.lockov'), 0, 'every key or touch counts');
    await t.page.clock.runFor(2 * 60000); await shows(t, '.lock h2', 'Enter your PIN');
  });

  app('the last evening of a month turns into the first day of the next', { now: '2026-12-31 23:58' }, async t => {
    await t.enter(); assert.ok(!(await t.app.locator('#secAdvice').innerText()).includes('Start January'));
    await t.away(4); await t.quiet(); await shows(t, '#secAdvice', 'Start January');
  });

  app('no connection: it says so, and works again when it is back', {}, async t => {
    t.down = true; await t.pin(); await says(t, 'No connection. Check your internet and try again.');
    t.down = false; await t.enter(); t.down = true; await t.act('refresh').click(); await shows(t, '.chip.bad', 'No connection');
    assert.ok((await t.text('#secTop')).includes('December 2026'), 'your numbers stay on screen'); await healthy(t);
    t.down = false; await t.act('refresh').click(); await shows(t, '.chip.ok', 'Up to date');
  });
});

describe('two devices', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('what the other device saves appears by itself, within a moment', {}, async (t, g) => {
    await t.enter(); await until('the live line', () => g.joined); assert.deepEqual([g.joined.signedIn, g.joined.want.map(w => w.table)], [true, ['kingdom_pulse']]);
    await typeIn(g, [['2026-12-21', 'Tea at work', 88, 'Daily', 'Food']]); await shows(t, '#secPay .pay', 'Tea at work'); assert.match(await t.text('.pay:has-text("Tea at work")'), /Expense · Food ₹88/); await t.quiet(); await seen(t, g);
    const n = names(t).length; await t.act('add').click(); await fill(t, { a: '12', n: 'Pen' }); await press(t, 'save'); await toast(t, '₹12 added'); await formGone(t); await new Promise(ok => setTimeout(ok, 500));
    assert.deepEqual(names(t).slice(n), ['kingdom_save'], 'its own save is not fetched a second time');
  });

  app('it does not disturb what you are typing', {}, async (t, g) => {
    await t.enter(); await until('the live line', () => g.joined); await t.act('add').click(); await fill(t, { a: '250', n: 'Tea stall' }); const n = names(t).length;
    await typeIn(g, [['2026-12-21', 'Bus', 20, 'Daily', 'Transport']]); await until('the news', () => names(t).slice(n).includes('kingdom_load')); await t.quiet();
    assert.deepEqual([await t.$('.ov [data-f="a"]').inputValue(), await t.$('.ov [data-f="n"]').inputValue()], ['250', 'Tea stall']); await press(t, 'save'); await toast(t, '₹250 added'); await formGone(t);
    const got = (await server(g)).entries['2026-12'].map(e => e.n); assert.ok(got.includes('Bus') && got.includes('Tea stall'));
  });

  app('the live line was gone for a while: the app catches up when it is back', {}, async (t, g) => {
    await t.enter(); await until('the live line', () => g.joined); g.joined = null; g.drop(); await typeIn(g, [['2026-12-21', 'Missed tea', 9, 'Daily', 'Food']]);
    await until('the line again', async () => { await t.page.clock.runFor(1500); return !!g.joined; }); await shows(t, '#secPay .pay', 'Missed tea');
  });

  app('back after three minutes: the newest numbers, also without the live line', {}, async (t, g) => {
    await t.enter(); g.socket = () => {}; const before = names(t).length; await t.away(1); assert.equal(names(t).length, before, 'one minute away changes nothing');
    await t.away(3); await until('a look', () => names(t).slice(before).includes('kingdom_load')); await t.quiet();
  });

  app('a new PIN on one device locks the other', {}, async (t, g) => {
    await t.enter(); await g.open(); await g.d.rpc('authenticated', g.me, 'kingdom_change_pin', { old_pin: '482193', new_pin: '905172' });
    await t.act('refresh').click(); await shows(t, '.lock h2', 'Enter your PIN'); await t.pin('482193'); await says(t, 'Wrong PIN'); await t.enter('905172');
  });
});
