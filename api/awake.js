/**
 * Supabase puts a free project to sleep after a week with hardly any use. Vercel calls this once a day,
 * and it asks the database a few times for the word "awake". It reads no amounts and needs no secret.
 */
'use strict';
const { settings } = require('../tools/settings.js');

module.exports = async (req, res) => {
  const { url, key } = settings(), said = [];
  res.setHeader('Cache-Control', 'no-store');
  if (!url || !key) return res.status(200).json({ database: 'none yet' });
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(`${url}/rest/v1/rpc/kingdom_awake`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}' }); said.push(r.ok ? await r.json() : r.status); } catch (e) { said.push('no answer'); }
  }
  if (said.includes('awake')) res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600'); /* so nobody can keep your database busy by calling this again and again */
  res.status(said.includes('awake') ? 200 : 502).json({ database: said.includes('awake') ? 'awake' : 'no answer' });
};
