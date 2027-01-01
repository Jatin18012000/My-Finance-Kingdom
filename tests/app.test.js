/**
 * Opening the app: login, new devices, the setup code, PIN, locking, and two devices at the same time. The real page in a real browser, on the real database.
 * Everything in here is invented. Needs Playwright with Chromium, otherwise these tests are skipped.
 */
'use strict';
const { describe, after } = require('node:test'), assert = require('node:assert/strict');
const { cloud, PIN } = require('./cloud.js'), { closeBrowser } = require('./browser.js'), { sample, typeIn } = require('./sample.js');
const { letIn, rs, until, shows, toast, server, names, healthy, app, fill, press, formSays, formGone } = require('./steps.js');

const box = (t, f) => t.$(`.login [data-f="${f}"]`), go = t => t.$('.login button[type="submit"]').click(), says = (t, words) => shows(t, '.lock .err', words);
const signIn = async (t, email, password, code) => { await box(t, 'email').fill(email); await box(t, 'password').fill(password); if (code !== undefined) await box(t, 'code').fill(code); await go(t); };
const seen = async (t, g, k = '2026-12') => { const c = (await server(g)).months[k].c, top = await t.text('#secTop'); for (const word of [rs(c.inc), rs(c.exp), `${rs(c.left)} left`]) assert.ok(top.includes(word), `${word} is missing in: ${top}`); };

const secondKey = async g => { await g.d.sql(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [g.user]); if (g.me) await g.d.sql(`update auth.sessions set aal = 'aal2' where id = $1`, [g.me.session_id]); };

describe('login', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('the very first day: make the login with the setup code, choose a PIN, start', { login: false, g: () => cloud({ account: false }) }, async (t, g) => {
    await shows(t, '.login h2', 'My Finance Kingdom'); await healthy(t, 'login'); await t.$('[data-k="other"]').click(); await shows(t, '.login', 'Setup code'); await healthy(t, 'first login');
    await go(t); await says(t, 'Fill in every box.');
    await signIn(t, 'me@example', 'long enough 1', g.code); await says(t, 'Check the email address.');
    await signIn(t, 'Me@Example.com', 'short', g.code); await says(t, 'at least 10 characters');
    await signIn(t, 'me@example.com', 'long enough 1', 'WRONG-CODE'); await says(t, 'The setup code is not right'); assert.equal(g.user, null);
    await signIn(t, 'me@example.com', 'password123', g.code); await says(t, 'too easy to guess'); assert.equal(g.user, null);
    await signIn(t, 'me@example.com', 'long enough 1', 'abcd efgh jkmn'); await shows(t, '.lock h2', 'Choose a PIN'); assert.equal(await t.count('.dots i'), 6);
    await t.pin('482193'); await shows(t, '.lock h2', 'Type it once more'); await t.pin('482194'); await says(t, 'Those two were different'); assert.equal(await t.text('.lock h2'), 'Choose a PIN');
    await t.pin('123456'); await says(t, 'easy to guess'); assert.equal(await t.text('.lock h2'), 'Choose a PIN');
    await t.enter(); await shows(t, '#secTop', 'Start this month with your salary'); assert.equal(await g.pinIs('482193'), true);
    assert.ok(!(await t.app.evaluate(() => JSON.stringify(localStorage))).includes('482193'), 'the PIN is not kept on the device');
  });

  app('a new device: the right password is not enough, another device has to allow it. After that only the PIN', { login: false, size: 'mac' }, async (t, g) => {
    await signIn(t, g.email, 'not the password'); await says(t, 'The email or the password is not right.');
    await signIn(t, g.email, g.password); await shows(t, '.bignum', /^\d\d$/); await healthy(t, 'waiting'); assert.equal(await t.count('.pad'), 0, 'no PIN is asked for yet'); await t.page.clock.runFor(9500); assert.equal(await t.count('.bignum'), 1, 'it waits');
    const one = await letIn(t, g); assert.match(one.name, /Linux, Chrome/); await shows(t, '.lock h2', 'Enter your PIN'); assert.equal(await t.count('#secTop'), 0);
    await t.enter(); await seen(t, g);
    await t.page.reload(); await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); await seen(t, g);
  });

  app('a new device that nobody lets in, and one that gives up', { login: false }, async (t, g) => {
    await signIn(t, g.email, g.password); await shows(t, '.bignum', /^\d\d$/); const [one] = (await g.ask('kingdom_load')).safety.asking; await g.ask('kingdom_refuse', { device: one.id }); await t.page.clock.runFor(3100); await says(t, 'That request is over'); assert.equal(await t.text('.login h2'), 'My Finance Kingdom');
    await signIn(t, g.email, g.password); await shows(t, '.bignum', /^\d\d$/); await t.$('[data-k="out"]').click(); await shows(t, '.login', 'You do this once on this device'); assert.ok(!(await t.app.evaluate(() => Object.keys(localStorage))).includes('bk-login')); assert.deepEqual((await g.ask('kingdom_load')).safety.asking, []);
  });

  app('with a second key its code comes first, then the other device', { login: false, size: 'small' }, async (t, g) => {
    await secondKey(g); await signIn(t, g.email, g.password); await shows(t, '.login h2', 'Your second key'); await healthy(t, 'second key'); const code = t.$('.login [data-f="proof"]');
    await code.fill('12345'); await go(t); await says(t, 'Type all six digits.'); await code.fill('000 000'); await go(t); await says(t, 'That code is not right'); await code.fill('314 159'); await go(t); await shows(t, '.bignum', /^\d\d$/);
    await letIn(t, g); await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); await seen(t, g);
  });

  app('PIN forgotten: another device that is open allows a new one', { size: 'small' }, async (t, g) => {
    await shows(t, '.lock h2', 'Enter your PIN'); await t.$('[data-k="help"]').click(); await shows(t, '.login h2', 'Forgot your PIN?'); await healthy(t, 'forgot');
    await t.$('.login [data-k="pin"]').click(); await shows(t, '.lock h2', 'Enter your PIN'); await t.$('[data-k="help"]').click(); await go(t); await shows(t, '.login h2', 'Ask your other device'); await healthy(t, 'asking');
    const one = await letIn(t, g); assert.equal(one.pin, true); await shows(t, '.lock h2', 'Choose a PIN'); await t.enter('905172'); await seen(t, { ...g, open: () => g.open('905172') }); assert.equal(await g.pinIs('905172'), true);
  });

  app('PIN forgotten, and the other device says no', {}, async (t, g) => {
    await shows(t, '.lock h2', 'Enter your PIN'); await t.$('[data-k="help"]').click(); await go(t); await shows(t, '.bignum', /^\d\d$/); await g.ask('kingdom_refuse', { device: (await g.ask('kingdom_load')).safety.asking[0].id }); await t.page.clock.runFor(3100); await says(t, 'did not allow it');
    await t.$('.login [data-k="pin"]').click(); await t.enter(); await seen(t, g);
  });

  app('password forgotten: a setup code sets another one, and only for the same email', { login: false }, async (t, g) => {
    await t.$('[data-k="other"]').click(); await signIn(t, 'somebody@example.com', 'a new long one', g.code); await says(t, 'This app belongs to another email address.');
    await signIn(t, g.email, 'a new long one', g.code); await shows(t, '.lock h2', 'Enter your PIN'); assert.equal(g.password, 'a new long one'); await t.enter(); g.me = null; await seen(t, g);
  });

  app('password and second key lost: the setup code takes the old key off, and a new PIN can be chosen at once', { login: false }, async (t, g) => {
    await secondKey(g); await signIn(t, g.email, g.password); await shows(t, '.login h2', 'Your second key'); await t.$('[data-k="lost"]').click(); await shows(t, '.login', 'I no longer have my authenticator app'); assert.equal(await t.$('.login [data-f="gone"]').isChecked(), true);
    await signIn(t, g.email, 'a new long one', g.code); await shows(t, '.lock h2', 'Enter your PIN'); assert.deepEqual(await g.d.sql('select 1 from auth.mfa_factors where user_id = $1', [g.user]), []); await t.$('[data-k="help"]').click(); await shows(t, '.lock h2', 'Choose a PIN'); await t.enter('905172'); assert.equal(await g.pinIs('905172'), true);
  });

  app('signing out leaves nothing of yours behind, but this device stays known', {}, async (t, g) => {
    await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="app"] summary').click(); await press(t, 'out'); await shows(t, '.ov [data-do="out"]', 'Tap again to sign out'); await press(t, 'out');
    await shows(t, '.login', 'You do this once on this device'); assert.equal(await t.count('#secTop'), 0); assert.equal((await t.app.locator('#app').innerHTML()), '');
    assert.ok(!(await t.app.evaluate(() => Object.keys(localStorage))).includes('bk-login'));
    await t.page.reload(); await shows(t, '.login h2', 'My Finance Kingdom'); await signIn(t, g.email, g.password); await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); await seen(t, g);
  });

  app('the login was ended from outside: the numbers leave the screen', {}, async (t, g) => {
    await t.enter(); await g.end(); await t.act('refresh').click(); await shows(t, '.login h2', 'My Finance Kingdom'); assert.equal(await t.count('#secTop'), 0);
    await signIn(t, g.email, g.password); await t.enter(); g.me = null; await seen(t, g);
  });

  app('after seven days without use a device signs in again', {}, async (t, g) => {
    await t.enter(); await t.away(7 * 24 * 60 + 5); await shows(t, '.login h2', 'My Finance Kingdom'); assert.equal(await t.count('#secTop'), 0); await signIn(t, g.email, g.password); await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); g.me = null; await seen(t, g);
  });

  app('the login renews itself, also after a long night', {}, async (t, g) => {
    await t.enter(); await t.away(9 * 60); await shows(t, '.lock h2', 'Enter your PIN'); await t.enter(); await seen(t, g); assert.ok(names(t).includes('refresh_token'));
  });
});

describe('the setup code', { concurrency: 2 }, () => {
  after(closeBrowser);

  app('lets a new device in when no other is at hand', { login: false }, async (t, g) => {
    await signIn(t, g.email, g.password); await shows(t, '.bignum', /^\d\d$/); await t.$('[data-k="code"]').click(); await shows(t, '.login h2', 'Setup code'); await healthy(t, 'code'); await t.$('.how summary').click(); await shows(t, '.how .line', 'select kingdom_private.new_setup_code();');
    await t.$('.login [data-f="code"]').fill('WRONG'); await go(t); await says(t, 'The setup code is not right'); await t.$('.login [data-f="code"]').fill(g.code); await go(t); await shows(t, '.lock h2', 'Choose a PIN'); await t.enter('905172'); assert.equal(await g.pinIs('905172'), true);
  });
  app('allows a new PIN', {}, async (t, g) => {
    await shows(t, '.lock h2', 'Enter your PIN'); await t.$('[data-k="help"]').click(); await t.$('[data-k="code"]').click(); await t.$('.login [data-f="code"]').fill(g.code.toLowerCase()); await go(t); await shows(t, '.lock h2', 'Choose a PIN'); await t.enter('905172'); await seen(t, { ...g, open: () => g.open('905172') });
  });
});

describe('PIN and locking', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('a PIN with 4 digits from the first version still opens it, and the app offers a longer one', {}, async (t, g) => {
    await g.open(); await g.d.sql(`update kingdom_private.pins set hash = extensions.crypt('2468', extensions.gen_salt('bf', 8)), kind = '4' where owner = $1`, [g.user]); await t.page.reload(); await until('four places', async () => (await t.count('.dots i')) === 4); await healthy(t, 'four digits'); await t.pin('2468'); await t.quiet();
    await t.act('pin').click(); await shows(t, '.lock h2', 'Your PIN now'); await t.pin('2468'); await until('six places', async () => (await t.count('.dots i')) === 6); await t.pin('905172'); await shows(t, '.lock h2', 'New PIN once more'); await t.pin('905172'); await toast(t, 'PIN changed'); await until('the advice to go', async () => !(await t.count('[data-act="pin"]'))); assert.equal(await g.pinIs('905172'), true);
  });

  app('a password instead of a PIN: from Settings, for every device, and back to six digits', {}, async (t, g) => {
    const W = 'four blue ducks fly'; await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="app"] summary').click(); await press(t, 'pin'); await t.pin(); await shows(t, '.lock h2', /^New PIN$/); await healthy(t, 'new PIN');
    for (const bad of ['123456', '777777', '121212']) { await t.pin(bad); await says(t, 'easy to guess'); } await t.$('.lock [data-k="word"]').click(); await shows(t, '.lock h2', /^New password$/); await healthy(t, 'new password');
    await t.word('short'); await says(t, 'at least 8 characters'); await t.word('password123'); await says(t, 'easy to guess'); await t.word(W); await shows(t, '.lock h2', 'New password once more'); await t.word(W + 's'); await says(t, 'Those two were different'); await t.word(W); await shows(t, '.lock h2', 'New password once more'); await t.word(W); await toast(t, 'Password changed'); assert.equal(await g.pinIs(W), true);
    await press(t, 'lock'); await shows(t, '.lock h2', 'Enter your password'); await healthy(t, 'password'); await t.word('four red ducks fly'); await says(t, 'Wrong password. 4 tries left.'); await t.word(W); await t.quiet(); await seen(t, { ...g, open: () => g.open(W) });
    assert.ok(!(await t.app.evaluate(() => JSON.stringify(localStorage))).includes('ducks'), 'the password is not kept on the device'); await t.page.reload(); await shows(t, '.lock h2', 'Enter your password'); await t.word(W); await t.quiet();
    await t.act('settings').click(); await t.$('details[data-sec="app"] summary').click(); await shows(t, '.ov [data-do="pin"]', 'Change password'); await press(t, 'pin'); await shows(t, '.lock h2', 'Your password now'); await t.word(W); await shows(t, '.lock h2', /^New PIN$/); await t.pin('905172'); await shows(t, '.lock h2', 'New PIN once more'); await t.pin('905172'); await toast(t, 'PIN changed'); assert.equal(await g.pinIs('905172'), true); await press(t, 'close'); await formGone(t);
  });

  app('another device chose a password: this one asks for it, also when it still thinks of six digits', {}, async (t, g) => {
    await t.enter(); await g.open(); assert.deepEqual(await g.d.rpc('authenticated', g.me, 'kingdom_change_pin', { old_pin: '482193', new_pin: 'four blue ducks fly' }), { ok: true }); await t.act('refresh').click(); await shows(t, '.lock h2', 'Enter your password'); await t.word('four blue ducks fly'); await t.quiet();
  });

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

  app('away for two minutes: the PIN comes back, nothing of the numbers is left in the page, and what you typed is still there', {}, async (t, g) => {
    await t.enter(); await t.act('add').click(); await fill(t, { a: '250', n: 'Tea stall' }); await t.away(.8); assert.equal(await t.count('.lockov'), 0, 'less than a minute is nothing');
    await t.away(2); await shows(t, '.lock h2', 'Enter your PIN'); const page = await t.app.evaluate(() => document.documentElement.outerHTML + JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + [...document.querySelectorAll('input')].map(x => x.value).join());
    for (const word of ['Home loan', 'Tea stall', '62,000', 'Axis card']) assert.ok(!page.includes(word), word + ' can still be read behind the PIN'); assert.equal((page.match(/₹\d/g) || []).length, 0);
    await until('the door in the database', async () => !(await g.d.sql('select 1 from kingdom_private.doors where owner = $1 and session <> $2', [g.user, g.me.session_id])).length);
    await t.enter(); assert.equal(await t.$('.ov [data-f="a"]').inputValue(), '250');
    await press(t, 'save'); await toast(t, '₹250 added'); await formGone(t); assert.equal((await server(g)).entries['2026-12'].filter(e => e.n === 'Tea stall').length, 1);
  });

  app('a Mac window that stays in sight locks itself after five minutes without use', { size: 'mac' }, async t => {
    await t.enter(); await t.page.clock.runFor(4 * 60000); await t.page.mouse.click(5, 5); await t.page.clock.runFor(4 * 60000); assert.equal(await t.count('.lockov'), 0, 'every key or touch counts');
    await t.page.clock.runFor(2 * 60000); await shows(t, '.lock h2', 'Enter your PIN');
  });

  app('the last evening of a month turns into the first day of the next', { now: '2026-12-31 23:58' }, async t => {
    await t.enter(); assert.ok(!(await t.app.locator('#secAdvice').innerText()).includes('Start January'));
    await t.away(4); await t.enter(); await shows(t, '#secAdvice', 'Start January');
  });

  app('no connection: it says so, and works again when it is back', {}, async t => {
    t.down = true; await t.pin(); await says(t, 'No connection. Check your internet and try again.');
    t.down = false; await t.enter(); t.down = true; await t.act('refresh').click(); await shows(t, '.chip.bad', 'No connection');
    assert.ok((await t.text('#secTop')).includes('December 2026'), 'your numbers stay on screen'); await healthy(t);
    t.down = false; await t.act('refresh').click(); await shows(t, '.chip.ok', 'Up to date');
  });
});

describe('a database from before, where nobody has pasted the new setup.sql yet', { concurrency: 2 }, () => {
  after(closeBrowser);
  /** Answers as the older database did. first: the very first one, which also knew no password and no kind of PIN. */
  const before = first => async () => {
    const g = await sample(), answer = g.answer, gone = name => [404, { code: 'PGRST202', message: 'Could not find the function public.' + name }];
    g.answer = async q => {
      const name = q.path.split('/').pop(); if (!q.path.startsWith('/rest/v1/rpc/')) return answer(q); if (['kingdom_sure', 'kingdom_safety', 'kingdom_seen', 'kingdom_phone', 'kingdom_ask_pin'].includes(name)) return gone(name);
      if (name === 'kingdom_door') { if (q.body && q.body !== '{}') return gone(name); const r = await answer({ ...q, body: JSON.stringify({ key: 'a1'.repeat(32), hint: '' }) }); if (r[0] === 200) { const d = r[1]; r[1] = first ? { pin: d.pin, wait: d.wait, fresh: false } : { pin: d.pin, kind: d.kind, may: d.may, wait: d.wait }; } return r; }
      const r = await answer(q); if (name === 'kingdom_load' || name === 'kingdom_save') delete r[1].safety; return r;
    }; return g;
  };
  for (const [name, first] of [['the second', false], ['the very first', true]]) app(`${name} version: everything from before goes on, and the app says what to do`, { g: before(first), size: first ? 'phone' : 'mac' }, async (t, g) => {
    if (first) { await g.open(); await g.d.sql(`update kingdom_private.pins set hash = extensions.crypt('2468', extensions.gen_salt('bf', 4)), kind = '4' where owner = $1`, [g.user]); await t.page.reload(); await until('four places', async () => (await t.count('.dots i')) === 4); await t.pin('2468'); await t.quiet(); g.open = async () => { const raw = await g.ask('kingdom_load'); return { state: require('../public/rules.js').state(raw, g.clock.ms), raw }; }; } else await t.enter();
    await seen(t, g); await shows(t, '#secAdvice', first ? 'Your database needs the newest version' : 'Your database can do more'); await healthy(t, 'old database'); await t.act('add').click(); await fill(t, { a: '12', n: 'Pen' }); await press(t, 'save'); await toast(t, '₹12 added'); await formGone(t);
    await t.act('month', '2026-09').click(); await t.act('edit', '2026-09').click(); await press(t, 'wipe'); await g.d.sql(`update kingdom_private.doors set sure = now() + interval '1 hour' where owner = $1`, [g.user]); /* an older database asks for no PIN here */ await press(t, 'wipe'); await toast(t, 'September deleted'); assert.equal(await t.count('.lockov'), 0);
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

  app('back after half a minute: the newest numbers, also without the live line', {}, async (t, g) => {
    await t.enter(); g.socket = () => {}; const before = names(t).length; await t.away(.5); assert.equal(names(t).length, before, 'a moment away changes nothing');
    await g.tick(2.5); await t.page.clock.setSystemTime(new Date(g.clock.ms)); await t.away(.5); await until('a look', () => names(t).slice(before).includes('kingdom_load')); await t.quiet();
  });

  app('a new PIN on one device locks the other', {}, async (t, g) => {
    await t.enter(); await g.open(); await g.d.rpc('authenticated', g.me, 'kingdom_change_pin', { old_pin: '482193', new_pin: '905172' });
    await t.act('refresh').click(); await shows(t, '.lock h2', 'Enter your PIN'); await t.pin('482193'); await says(t, 'Wrong PIN'); await t.enter('905172');
  });
});
