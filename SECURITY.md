# Security

**You found a way to get at somebody's numbers?** Please do not write it into a public issue. Open the tab **Security** of this project and press **Report a vulnerability**. If that button is not there, open an issue that only says that you found something, without any details.

What the app promises, and where it is done:

| Promise | Where |
|---|---|
| On the website the numbers never leave the device. They are locked with AES-GCM, with a key made from the PIN (PBKDF2, 310,000 rounds) | `public/device.js` |
| Five wrong PINs close the app for five minutes | `public/device.js`, `home/server.js`, `supabase/setup.sql` |
| The page may talk to its own address only, or to your own database. No outside scripts | `vercel.json`, `tools/build.js` |
| The server on your own computer answers this computer only, unless you start it for the iPad. Other websites cannot use it | `home/server.js` |
| Only shared Google Sheets are fetched, from Google only, and nothing is kept | `api/sheet.js` |
| In your own cloud there is only one login, and without the PIN the database gives out nothing | `supabase/setup.sql` |

What it cannot promise: a PIN with 4 digits has 10,000 possibilities. Somebody who has your unlocked device, copies the locked numbers and has time can try them all. So lock the device itself too.
