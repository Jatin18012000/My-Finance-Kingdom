/**
 * The three values that join this app to your own Supabase project. They are kept in Vercel, under Settings, Environment Variables.
 *
 *   SUPABASE_URL              the address of your project. Public.
 *   SUPABASE_PUBLISHABLE_KEY  Public: without your login and your PIN it opens nothing.
 *   SUPABASE_SECRET_KEY       SECRET. Only api/claim.js uses it, on the server, to create your login. It must never reach the page.
 */
'use strict';

/* The names Vercel's own Supabase integration uses work too. */
const NAMES = {
  url: ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL'],
  key: ['SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'],
  secret: ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
};
const pick = (env, names) => names.map(n => String(env[n] || '').trim().replace(/^["']|["']$/g, '').trim()).find(Boolean) || '';

/* The address, however it was copied: the project URL, the address of the dashboard, or only the project ID. */
function address(text) {
  const m = /^(?:https?:\/\/)?([a-z0-9]{20})\.supabase\.co(?:\/|$)/.exec(text) || /supabase\.com\/dashboard\/project\/([a-z0-9]{20})(?:[/?#]|$)/.exec(text) || /^([a-z0-9]{20})$/.exec(text);
  return m ? `https://${m[1]}.supabase.co` : '';
}
/* Which kind of key is this? The older, long keys carry their kind inside. */
function kindOfKey(key) {
  if (/^sb_publishable_[\w-]{10,}$/.test(key)) return 'public';
  if (/^sb_secret_/.test(key)) return 'secret';
  try { return { anon: 'public', service_role: 'secret' }[JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role] || ''; } catch (e) { return ''; }
}

/** {url, key, secret, none, problems}. none: nothing was filled in at all. problems: what is wrong, in plain words. */
function settings(env = process.env) {
  const given = { url: pick(env, NAMES.url), key: pick(env, NAMES.key), secret: pick(env, NAMES.secret) }, problems = [], url = address(given.url);
  const none = !given.url && !given.key && !given.secret;
  if (!none) {
    if (!given.url) problems.push('SUPABASE_URL is missing.');
    else if (!url) problems.push('SUPABASE_URL should look like https://abcdefghijklmnopqrst.supabase.co');
    if (!given.key) problems.push('SUPABASE_PUBLISHABLE_KEY is missing.');
    else if (kindOfKey(given.key) === 'secret') problems.push('SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Everybody could read it there. Put the key that starts with sb_publishable_ in its place.');
    else if (kindOfKey(given.key) !== 'public') problems.push('SUPABASE_PUBLISHABLE_KEY should start with sb_publishable_');
    if (!given.secret) problems.push('SUPABASE_SECRET_KEY is missing. Without it nobody can create a login.');
    else if (kindOfKey(given.secret) !== 'secret') problems.push('SUPABASE_SECRET_KEY should start with sb_secret_');
  }
  return { url, key: kindOfKey(given.key) === 'public' ? given.key : '', secret: kindOfKey(given.secret) === 'secret' ? given.secret : '', none, problems };
}

module.exports = { settings };
