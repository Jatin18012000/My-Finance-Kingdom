/**
 * Every page and every form on eight window sizes, from a small iPhone to a large MacBook. Everything in here is invented.
 * Needs Playwright with Chromium, otherwise these tests are skipped.
 */
'use strict';
const { describe, after } = require('node:test'), assert = require('node:assert/strict');
const { closeBrowser } = require('./browser.js'), { everyForm, healthy, app } = require('./steps.js');

describe('every screen, every size', { concurrency: 4 }, () => {
  after(closeBrowser);
  for (const [size, width] of [['small', 320], ['phone', 393], ['big', 430], ['tablet', 810], ['macsmall', 1000], ['wide', 1194], ['mac', 1440], ['macbig', 1728]]) app(`nothing is wider than a screen of ${width} points`, { size, more: true }, async t => {
    assert.equal(await t.app.evaluate(() => innerWidth), width);
    await healthy(t, 'PIN'); await t.enter(); await healthy(t, 'page');
    for (const k of ['2026-08', '2026-10', '2026-12']) { await t.act('month', k).click(); await healthy(t, k); }
    for (const what of ['all', 'kinds']) if (await t.count(`[data-act="more"][data-arg="${what}"]`)) await t.act('more', what).click();
    await healthy(t, 'all entries');
    await everyForm(t, async form => {
      await healthy(t, form);
      if (form === 'safety') return; /* it has no button at the end */
      const b = await t.$('.ov .sfoot .gold').boundingBox(), high = await t.app.evaluate(() => innerHeight); assert.ok(b.y >= 0 && b.y + b.height <= high, `the main button of "${form}" is always in reach`);
    });
  });
});
