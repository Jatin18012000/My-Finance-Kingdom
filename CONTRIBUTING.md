# Changing the code

There is no framework, nothing to compile and no package in the app itself. `node start.js` shows your changes as soon as you load the page again.

## What is where

| Where | What |
|---|---|
| `public/rules.js` | **Counts.** Every amount, star and net worth comes from here, and nowhere else |
| `public/app.js`, `app.css` | Draws the numbers, rooms, forms, the first start and the PIN |
| `public/device.js`, `home.js`, `store.js` | **The three places for the numbers.** This device (locked with the PIN or password), your own computer, your own Supabase. They have the same functions, called `window.Store`, and only one of them is active. `Store.has` says what a place can do, for example messages |
| `public/safe.js` | Locks a backup file with a password, and opens it again |
| `public/sw.js` | Shows the messages of your own cloud on the phone. It keeps nothing, so the page is always the newest one |
| `public/sheet.js`, `excel.js` | Reads sheets and lists, writes Excel files |
| `public/sample.js`, `sample.json` | The sample entries, moved to today |
| `public/world.js`, `stage.js`, `jewels.js` | The 3D kingdom, its camera and films, and the 3D charts. They get finished numbers and count nothing |
| `public/world/` | Models and surfaces, made by the scripts in [`models/`](models/README.md) |
| `start.js`, `home/server.js` | The app on your own computer. Only Node.js, no packages |
| `api/sheet.js` | Fetches a shared Google Sheet, because a page may not do that itself. It asks Google and nobody else |
| `api/claim.js`, `api/awake.js`, `api/alarm.js`, `supabase/setup.sql` | Only for your own cloud: the first login, the daily call, the messages to the phone, and the database with all its locks |
| `tools/build.js` | Vercel runs it before every deployment. Without values it makes the public website, with your three values your own private copy |
| `tools/check.js` | Reads a sheet like the app does. The others there make the sample and the two sheets |
| `tests/` | Invented data, a real Postgres engine, and a real browser. `attack.test.js` holds the attacks, `race.test.js` the crowds, `old/` the databases that people may still have |
| `.github/workflows/attacks.yml` | Runs all of it with every change and once a week. Only here, not in your own copy |

## Tests

```bash
cd tests
npm install
npm test
```

The screen tests need [Playwright](https://playwright.dev) with Chromium and are skipped without it. `npm run test:locks` and `npm run test:attacks` are the quick ones. The 3D kingdom takes longest: without a graphics card the browser draws it by hand.

## Rules

- Tests stay green, and a new rule gets a new test.
- What `public/rules.js` does when something is saved, `supabase/setup.sql` does too. A test compares the two.
- The page has a strict security policy: no code inside the HTML, no outside scripts, no outside addresses. Everything it needs lies in `public/`.
- `setup.sql` is for a new database and for one that is in use: people paste the same file again to get a new version. A test does it with every version in `tests/old/` and compares the result with a new one. So before you change `setup.sql`, put the present one there.
- Something that deletes or replaces numbers asks for the PIN again, in all three places: the store throws `SURE`, the page asks and repeats the call.
- Changed a file in `public/world/`? Run `models/stamp.py`, so that devices fetch the new one.
- **Only invented numbers.** `sample.json`, both sheets, the tests and all pictures show a household that does not exist. Keep it that way, also in issues and pull requests.

By sending a change you agree that it is under the [MIT licence](LICENSE), like the rest.
