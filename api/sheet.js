/**
 * Fetches one Google Sheet as an Excel file, because a web page may not do that itself. The page reads it, see public/sheet.js.
 * It only ever asks Google, only for a sheet that is shared with "Anyone with the link", and keeps nothing.
 */
'use strict';
const MAX = 4 * 1024 * 1024 /* Vercel sends no more than 4.5 MB in one answer */, WAIT = 20000, XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The address of the Excel file for the link of a sheet, or ''. Nothing of the link is used except its ID. */
function address(link) {
  const s = String(link || '').trim(), open = /^https:\/\/docs\.google\.com\/(?:a\/[\w.-]+\/)?spreadsheets\/(?:u\/\d+\/)?d\/e\/([\w-]{20,200})\//.exec(s); if (open) return `https://docs.google.com/spreadsheets/d/e/${open[1]}/pub?output=xlsx`;
  const own = /^https:\/\/docs\.google\.com\/(?:a\/[\w.-]+\/)?spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,200})(?:[/?#]|$)/.exec(s); return own ? `https://docs.google.com/spreadsheets/d/${own[1]}/export?format=xlsx` : '';
}
const google = u => u.protocol === 'https:' && (u.hostname === 'docs.google.com' || /^[\w-]+(?:\.[\w-]+)*\.googleusercontent\.com$/.test(u.hostname));

/** {file} or {error}. ask: how to reach Google, the tests bring their own. */
async function sheet(link, ask = fetch) {
  let url = address(link); if (!url) return { status: 400, error: 'NOT_GOOGLE' };
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), WAIT);
  try {
    for (let i = 0; i < 6; i++) {
      const r = await ask(url, { redirect: 'manual', signal: stop.signal, headers: { accept: XLSX } });
      if (r.status >= 300 && r.status < 400) { const next = new URL(r.headers.get('location') || '', url); if (/^accounts\.google\./.test(next.hostname) || /ServiceLogin/.test(next.pathname)) return { status: 403, error: 'PRIVATE_SHEET' }; if (!google(next)) return { status: 502, error: 'NO_GOOGLE' }; url = next.href; continue; }
      if (r.status === 401 || r.status === 403) return { status: 403, error: 'PRIVATE_SHEET' }; if (r.status === 404 || r.status === 410 || r.status === 400) return { status: 404, error: 'NO_SUCH_SHEET' }; if (r.status !== 200) return { status: 502, error: 'NO_GOOGLE' };
      if (+(r.headers.get('content-length') || 0) > MAX) return { status: 413, error: 'BIG_SHEET' };
      const parts = []; let size = 0; for await (const x of r.body) { size += x.length; if (size > MAX) { stop.abort(); return { status: 413, error: 'BIG_SHEET' }; } parts.push(x); } const file = Buffer.concat(parts);
      return file.subarray(0, 2).toString('latin1') === 'PK' ? { status: 200, file } : { status: 403, error: 'PRIVATE_SHEET' }; /* a page to sign in, instead of the sheet */
    }
    return { status: 502, error: 'NO_GOOGLE' };
  } catch (e) { return { status: 502, error: 'NO_GOOGLE' }; } finally { clearTimeout(timer); }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST_ONLY' });
  let p = null; try { p = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch (e) { /* not a form of this app */ }
  const r = await sheet(p && p.link); if (r.error) return res.status(r.status).json({ error: r.error });
  res.setHeader('Content-Type', XLSX); res.status(200).send(r.file);
};
module.exports.sheet = sheet; module.exports.address = address;
