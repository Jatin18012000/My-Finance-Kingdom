# Security

**You found a way to get at somebody's numbers?** Please do not write it into a public issue. Open the tab **Security** of this project and press **Report a vulnerability**. If that button is not there, open an issue that only says that you found something, without any details.

What the app promises, and where it is done:

| Promise | Where |
|---|---|
| On the website the numbers never leave the device. They are locked with AES-GCM, with a key made from the PIN or password (PBKDF2, 600,000 rounds). The earlier days beside them are locked the same way | `public/device.js` |
| Five wrong PINs close the app for five minutes, the sixth for half an hour, every one after that for two hours. On your own computer and in your own cloud the tenth in a row throws the device out | `public/device.js`, `home/server.js`, `supabase/setup.sql` |
| A device that you have not allowed gets nothing, not even a try at the PIN. It needs the two digits that it shows, typed on a device of yours | `home/server.js`, `supabase/setup.sql` |
| Deleting a month, replacing everything, going back to an earlier day and throwing out a device need the PIN again. The server and the database ask for it, not only the page | `public/device.js`, `home/server.js`, `supabase/setup.sql` |
| What was there before is kept, and the diary says who did what. Neither can be changed from the page of your own cloud | the same |
| A backup file opens only with its own password (PBKDF2, 600,000 rounds, AES-GCM), and a changed file is noticed | `public/safe.js` |
| The page may talk to its own address only, or to your own database. No outside scripts | `vercel.json`, `tools/build.js` |
| The server on your own computer answers this computer only, unless you start it for the iPad. Other websites cannot use it | `home/server.js` |
| Only shared Google Sheets are fetched, from Google only, and nothing is kept | `api/sheet.js` |
| In your own cloud there is only one login, and without the PIN the database gives out nothing. A login that has ended opens nothing any more, seven days without use end it, and a password alone can neither replace the PIN nor let a new device in. With a second key a login needs a code as well | `supabase/setup.sql` |
| The messages to your phone are locked for that phone alone (RFC 8291), and never hold an amount | `api/alarm.js` |
| While the app is locked, none of your numbers is left in the page. It locks after one minute away or five minutes without a touch | `public/app.js` |
| Damaged or malicious files cannot stop the app: backups are checked, and Excel files that are far too big are refused while they unfold | `public/rules.js`, `public/sheet.js` |

**It is attacked on purpose.** `tests/attack.test.js` runs with every change and once a week: SQL in every field, every table and function without permission, malicious text on every screen, manipulated backups and Excel files, the server on your own computer, links that lead somewhere else, stray secrets. `tests/race.test.js` lets a hundred guesses and saves arrive at the very same moment. The two outside libraries are compared with what their makers published, and checked for known flaws.

What it cannot promise:

- **A PIN with 6 digits has a million possibilities.** That is enough against everybody who picks up your device, because the app makes them wait. But on the website the locked numbers lie on the device itself. Somebody who copies them from your unlocked device and owns strong computers can try every PIN there, without any waiting. Against that, lock the device itself, or use a long password instead of a PIN.
- **In your Wi-Fi at home the way from your computer to the iPad is not encrypted.** A new device cannot come in by itself, but somebody in the same Wi-Fi with the right tools could read along. So use `node start.js ipad` only in a Wi-Fi you trust.
- **Your own device has to be healthy.** A malicious browser extension or a virus on it can see what you see.
- **Your accounts are part of the lock.** Whoever gets into your Supabase, Vercel or GitHub account can reach your own cloud. Turn on two-step login there.
