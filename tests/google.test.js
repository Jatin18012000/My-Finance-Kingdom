/** api/sheet.js: it fetches one shared Google Sheet, and nothing else. Google is played by a stand-in here. */
'use strict';
const { describe, it } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const handler = require('../api/sheet.js'), { sheet, address } = handler, Sheet = require('../public/sheet.js');

const ID = '1AnInventedSheetForATest_0123456789', LINK = `https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`, FILE = fs.readFileSync(path.join(__dirname, '..', 'public', 'sheet', 'example.xlsx'));
const page = (status, body = '', headers = {}) => new Response(status >= 300 && status < 400 ? null : body, { status, headers });
/** A stand-in for Google that remembers what it was asked. */
const google = (...answers) => { const asked = []; return Object.assign(async (url, o) => { asked.push(url); assert.equal(o.redirect, 'manual', 'every step is looked at first'); const a = answers[Math.min(asked.length, answers.length) - 1]; if (a instanceof Error) throw a; return a(); }, { asked }); };

describe('the link of a sheet', () => {
  it('works however it was copied', () => {
    const own = `https://docs.google.com/spreadsheets/d/${ID}/export?format=xlsx`; for (const l of [LINK, ` ${LINK}\n`, `https://docs.google.com/spreadsheets/d/${ID}`, `https://docs.google.com/spreadsheets/d/${ID}/view#gid=0`, `https://docs.google.com/spreadsheets/u/1/d/${ID}/edit`, `https://docs.google.com/a/example.com/spreadsheets/d/${ID}/edit`]) assert.equal(address(l), own, l);
    assert.equal(address(`https://docs.google.com/spreadsheets/d/e/2PACX-${ID}/pubhtml?gid=0`), `https://docs.google.com/spreadsheets/d/e/2PACX-${ID}/pub?output=xlsx`, 'published to the web');
  });
  it('anything else is refused, and nobody is asked', async () => {
    const ask = google(() => page(200, FILE)); for (const l of ['', null, 'hello', 'http://docs.google.com/spreadsheets/d/' + ID, `https://docs.google.com.evil.example/spreadsheets/d/${ID}/edit`, `https://evil.example/https://docs.google.com/spreadsheets/d/${ID}/edit`, `https://docs.google.com@evil.example/spreadsheets/d/${ID}/edit`, `https://docs.google.com/document/d/${ID}/edit`, 'https://docs.google.com/spreadsheets/d/../../x', 'http://169.254.169.254/', 'file:///etc/passwd', { a: 1 }]) assert.deepEqual(await sheet(l, ask), { status: 400, error: 'NOT_GOOGLE' }, String(l)); assert.equal(ask.asked.length, 0);
  });
});

describe('fetching it', () => {
  it('follows Google to the file, and gives it on as it is', async () => {
    const ask = google(() => page(307, '', { location: 'https://doc-0s-9k-sheets.googleusercontent.com/export/abc?format=xlsx' }), () => page(200, FILE)), r = await sheet(LINK, ask); assert.equal(r.status, 200); assert.ok(r.file.equals(FILE)); assert.deepEqual(ask.asked, [`https://docs.google.com/spreadsheets/d/${ID}/export?format=xlsx`, 'https://doc-0s-9k-sheets.googleusercontent.com/export/abc?format=xlsx']); assert.equal((await Sheet.read(r.file, Date.parse('2026-12-21T12:00:00Z'))).found.months, 14);
  });
  it('says what is wrong', async () => {
    const error = async (...a) => (await sheet(LINK, google(...a))).error; assert.equal(await error(() => page(302, '', { location: 'https://accounts.google.com/ServiceLogin?continue=x' })), 'PRIVATE_SHEET'); assert.equal(await error(() => page(401)), 'PRIVATE_SHEET'); assert.equal(await error(() => page(200, '<!DOCTYPE html><title>Sign in</title>')), 'PRIVATE_SHEET'); assert.equal(await error(() => page(404)), 'NO_SUCH_SHEET'); assert.equal(await error(() => page(500)), 'NO_GOOGLE'); assert.equal(await error(new Error('down')), 'NO_GOOGLE');
    assert.equal(await error(() => page(200, FILE, { 'content-length': String(9e6) })), 'BIG_SHEET'); assert.equal(await error(() => page(200, Buffer.alloc(4.2 * 1024 * 1024, 'PK'))), 'BIG_SHEET', 'also when the size was not told before');
  });
  it('never goes anywhere else, whatever an answer says', async () => { for (const to of ['https://evil.example/x', 'http://docs.google.com/x', 'https://googleusercontent.com.evil.example/', 'http://169.254.169.254/latest', '//evil.example/']) { const ask = google(() => page(302, '', { location: to }), () => page(200, FILE)); assert.deepEqual([(await sheet(LINK, ask)).error, ask.asked.length], ['NO_GOOGLE', 1], to); } const round = google(() => page(302, '', { location: `https://docs.google.com/spreadsheets/d/${ID}/again` })); assert.equal((await sheet(LINK, round)).error, 'NO_GOOGLE'); assert.ok(round.asked.length < 8, 'and not in circles'); });
});

describe('the address /api/sheet', () => {
  const call = async req => { const said = { headers: {} }, res = { setHeader(k, v) { said.headers[k] = v; }, status(n) { said.status = n; return res; }, json(v) { said.body = v; }, send(v) { said.body = v; } }; await handler(req, res); return said; };
  it('takes a POST with a link, and keeps nothing', async () => {
    assert.equal((await call({ method: 'GET' })).status, 405); assert.deepEqual((await call({ method: 'POST', body: '{ broken' })).body, { error: 'NOT_GOOGLE' }); const real = global.fetch; global.fetch = google(() => page(200, FILE)); try { for (const body of [{ link: LINK }, JSON.stringify({ link: LINK })]) { const r = await call({ method: 'POST', body }); assert.equal(r.status, 200); assert.ok(r.body.equals(FILE)); assert.equal(r.headers['Cache-Control'], 'no-store'); assert.match(r.headers['Content-Type'], /spreadsheetml/); } } finally { global.fetch = real; }
  });
});
