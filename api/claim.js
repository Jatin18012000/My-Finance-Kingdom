/**
 * Creates the only login of this app, or sets a new password for it. Both need a one-time setup code from the database:
 *   select kingdom_private.new_setup_code();
 * It runs on the server, the only place that knows the secret key. The page never sees that key.
 */
'use strict';
const { settings } = require('../tools/settings.js');

const answer = (status, error, more) => ({ status, body: error ? { error } : { ok: true, ...more } });

/** p: {email, password, code, app}. app "gone": the authenticator app is lost too. ask: how to reach Supabase, the tests bring their own. */
async function claim(p, { url, secret, ask = fetch }) {
  if (!url || !secret) return answer(500, 'NO_KEYS');
  const email = String(p.email || '').trim().toLowerCase(), password = String(p.password || ''), code = String(p.code || '').slice(0, 40);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return answer(400, 'BAD_EMAIL');
  if (password.length < 10 || password.length > 72) return answer(400, 'SHORT_PASSWORD');

  const send = async (method, path, body = {}) => {
    const r = await ask(url + path, { method, headers: { apikey: secret, authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) });
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { /* no answer to read */ }
    return { ok: r.ok, status: r.status, data };
  };
  const right = await send('POST', '/rest/v1/rpc/kingdom_check_code', { code });
  if (!right.ok) return answer(500, right.status === 401 ? 'WRONG_KEYS' : right.status === 404 ? 'NO_DATABASE' : 'SERVER');
  if (right.data !== true) return answer(403, 'WRONG_CODE');

  const found = await send('POST', '/rest/v1/rpc/kingdom_owner'), owner = found.data;
  if (!found.ok) return answer(500, 'SERVER');
  const weak = r => (/password/i.test(JSON.stringify(r.data || '')) ? answer(400, 'WEAK_PASSWORD') : answer(500, 'SERVER'));
  if (owner) {
    if (owner.email !== email) return answer(403, 'OTHER_EMAIL');
    const r = await send('PUT', `/auth/v1/admin/users/${owner.id}`, { password });
    if (!r.ok) return weak(r);
    if (p.app === 'gone') { /* it is taken off, and a new one can be set up */
      const list = await send('GET', `/auth/v1/admin/users/${owner.id}/factors`);
      for (const f of Array.isArray(list.data) ? list.data : []) await send('DELETE', `/auth/v1/admin/users/${owner.id}/factors/${f.id}`);
    }
    await send('POST', '/rest/v1/rpc/kingdom_used_code'); /* every login ends, and the next one needs no other device */
    return answer(200, '', { made: false });
  }
  const r = await send('POST', '/auth/v1/admin/users', { email, password, email_confirm: true, user_metadata: { setup_code: code } });
  return r.ok ? answer(200, '', { made: true }) : weak(r);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST_ONLY' });
  let p = null; try { p = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch (e) { /* not a form of this app */ }
  let r; try { r = await claim(p && typeof p === 'object' ? p : {}, settings()); } catch (e) { r = answer(502, 'NO_ANSWER'); }
  res.status(r.status).json(r.body);
};
module.exports.claim = claim;
