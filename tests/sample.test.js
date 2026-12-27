/** The sample entries, and that every way of keeping the numbers counts the same. Everything is invented. */
'use strict';
const { describe, it } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { cloud } = require('./cloud.js'), K = require('../public/rules.js'), Sample = require('../public/sample.js');
const SAMPLE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'sample.json'), 'utf8')), plain = x => JSON.parse(JSON.stringify(x));

describe('the sample entries', () => {
  it('always look as if they were typed until today', () => {
    for (const day of ['2026-12-21', '2027-02-28', '2027-03-01', '2028-02-29', '2031-08-15']) {
      const raw = Sample.fresh(SAMPLE, day), st = K.state(raw, Date.parse(day + 'T12:00:00Z')), ks = Object.keys(st.months).sort(); assert.equal(ks.at(-1), day.slice(0, 7)); assert.equal(ks.length, 14); assert.ok(raw.entries.every(e => e.d.slice(0, 7) === day.slice(0, 7) && e.d <= day), day);
      assert.equal(st.cfg.emis.filter(e => e.end >= day.slice(0, 7)).length, 2); assert.equal(ks.reduce((n, k) => n + st.months[k].c.stars, 0), 37, 'the same stars'); assert.equal(st.hints.length, 0);
    }
    assert.deepEqual(plain(Sample.fresh(SAMPLE, '2026-12-21').months), SAMPLE.months);
  });
  it('are marked, so the app can say what they are, and zero really is zero', () => {
    const none = { made: 1, pulse: 0, settings: {}, months: {}, entries: [] }, full = K.saved(none, Sample.patch(SAMPLE, '2026-12-21')), zero = K.saved(full, { clean: true }); assert.equal(K.state(full).cfg.sample, true);
    assert.deepEqual({ settings: zero.settings.values, months: zero.months, entries: zero.entries }, { settings: {}, months: {}, entries: [] }); assert.equal(K.state(zero).cfg.sample, false); assert.equal(K.state(zero).cfg.emis.length, 0); assert.ok(zero.made > full.made && zero.pulse > full.pulse);
  });
  it('a clock that was set back does not hide what is new', () => { const a = K.saved({ made: 5000, pulse: 1, settings: {}, months: {}, entries: [] }, { months: { '2026-12': [] } }, 1000); assert.ok(a.made > 5000); });
});

describe('without a database', () => {
  it('a save does exactly what the database does', async () => {
    const g = await cloud({ now: '2026-12-21 20:00' }), first = Sample.patch(SAMPLE, K.today()); let mine = K.saved({ made: 1, pulse: 0, settings: {}, months: {}, entries: [] }, first); await g.open(); await g.save(first); let real = await g.open();
    const day = K.today(), month = day.slice(0, 7), emis = raw => K.state(raw).cfg.emis.map(e => (e.name === 'Scooter' ? { ...e, was: 'Scooter', name: 'Red scooter' } : e)), same = what => { const a = plain(K.state(mine)), b = plain(K.state(real.raw)); for (const s of [a, b]) { delete s.made; delete s.pulse; delete s.cfg.worth; for (const k of Object.keys(s.entries)) s.entries[k].sort((x, y) => (x.id < y.id ? -1 : 1)); } assert.deepEqual(a, b, what); };
    same('sample'); for (const [what, make] of [['an entry', () => K.entryPatch({ id: 'typed-abcdef', d: day, n: 'Tea', a: 20, t: 'daily', c: 'Food' })], ['a month', () => K.monthPatch(month, [{ n: 'Salary', a: 90000, t: 'income' }, { n: 'Scooter', a: 2400, t: 'emi', e: 'Scooter' }])], ['a new name for an EMI', raw => K.settingsPatch(raw, { settings: { dailyLimit: 8000 }, emis: emis(raw) })], ['a deleted entry', () => ({ gone: ['sheet-000002'] })], ['a deleted month', raw => ({ months: { [Object.keys(raw.months).sort()[0]]: null } })],
      ['a changed entry', () => K.entryPatch({ id: 'typed-abcdef', d: day, n: 'Tea and cake', a: 80, t: 'daily', c: 'Food' })], ['back to zero', () => ({ clean: true })], ['a new beginning', () => K.monthPatch(month, [{ n: 'Salary', a: 100, t: 'income' }])]]) { const p = make(mine); mine = K.saved(mine, p); await g.save(make(real.raw)); real = await g.open(); same(what); if (what === 'a new name for an EMI') assert.ok(K.state(mine).months[month].items.some(i => i.e === 'Red scooter')); }
  });
});
