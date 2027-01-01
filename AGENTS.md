# For the AI that helps with My Finance Kingdom

A person wants to see their own budget in this app. You help them get there. They may never have written code, so do the technical part yourself wherever you can, and explain the rest click by click.

## How to talk to them

- One question at a time, in plain words and in their language. Offer choices where you can.
- Say what you are about to do before you do it, and what they will see afterwards.
- Do not guess an amount, a date or a type. Ask.

## What must never happen

- **Their numbers never go into a public place.** Work in the folder `private/` (git ignores it, and `my-*.xlsx` too). Never commit a filled-in sheet, a backup or a screenshot with real amounts. If they have their own copy of this repository, check that it is private.
- **`SUPABASE_SECRET_KEY` never goes into the page, the repository or the chat.** The person pastes it straight into Vercel. If they paste it to you by mistake, tell them to make a new one in Supabase (Settings, API Keys) and to delete the old one.
- Never ask for their PIN, the password of the app, the password of a backup file, a code from their authenticator app, a card number, a bank login or an OTP. The app asks the person for the first four, and you need none of them.
- Do not weaken the locks in `supabase/setup.sql`, `home/server.js` or the headers in `vercel.json` to make something work.

## Part 1: where to run it

Ask which of the three fits. If they do not know, take the first: they can change later with a backup.

| They want | Way | What you do |
|---|---|---|
| to start now, on one device | the website, https://my-finance-kingdom.vercel.app | Nothing to install. On an iPhone or iPad they first add it to the Home Screen and open it from there, because it keeps separate numbers from Safari. [docs/INSTALL.md](docs/INSTALL.md#iphone-ipad-and-android) |
| everything on their own computer, perhaps with an iPad in the same Wi-Fi | `home/server.js` | `git clone`, then `node start.js` (Node 20 or newer, no packages). For the iPad `node start.js ipad`: a new device shows two digits and waits until the person types them on the computer, in the open app or in the window of `start.js`. Their numbers are in `~/my-kingdom-data`, not in the repository. [docs/INSTALL.md](docs/INSTALL.md) |
| the same numbers on all devices, everywhere | their own Supabase and Vercel | Below, and [docs/CLOUD.md](docs/CLOUD.md) for a person who clicks |

If you work on their computer, start the server in the background or in a window of its own: it runs until it is stopped. In the background nobody can type into its window, so a new iPad is then allowed in the open app on the computer. `--no-open` keeps the browser closed, `--port` and `--folder` change the rest.

### Their own cloud

If you have tools for Supabase, Vercel or GitHub, you can do most of it:

1. **Database.** A new Supabase project (ask before you create one, the free plan has a limit). Run all of `supabase/setup.sql`. Its last answer is the setup code, good for seven days: give it to the person. Is there a database from an older version already? Put the newest app online first, then run the same file again: it brings the database up to date, and every number, the login, the PIN and the devices that are signed in stay. A new one: `select kingdom_private.new_setup_code();`
2. **App.** A **private** copy of this repository, joined to a Vercel project. Framework: other. No root directory, no build settings: `vercel.json` has them. Three environment variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. The names of Vercel's own Supabase integration are understood too, see `tools/settings.js`. A wrong value stops the build, and the log says which one.
   New Vercel projects put Vercel's own login in front of the `….vercel.app` address ("Vercel Authentication"). The app has its own login and PIN, so the production address must be open, or the person's phone is locked out: Settings, Deployment Protection, **Only Preview Deployments**. With the API: `ssoProtection.deploymentType` = `prod_deployment_urls_and_all_previews`.
3. **Login.** The person opens the address, presses **First time here, or password forgotten?**, and types email, a new password and the setup code. Then they choose a PIN. This part is theirs alone. After that suggest the three things in **Menu**, **Safety**: second key, messages on the phone, a backup file ([docs/CLOUD.md](docs/CLOUD.md#4-make-it-even-safer)). Every further device has to be allowed on one that is in already.

**It works when:** the address opens without a Vercel login, also in a private window, it asks for the app's own login and not "How do you want to start?", the person can create the login, `/api/awake` answers `{"database":"awake"}`, and `/api/alarm` answers with a `key`.

## Part 2: their numbers

[docs/SHEET.md](docs/SHEET.md) says what the app can read. Two kinds:

- **A list with a date and an amount in each row** (their own list, a bank statement as `.xlsx`). It can go in as it is. Try it first: `node tools/check.js private/my-list.xlsx`.
- **The budget sheet**, `public/sheet/my-finance-sheet.xlsx`. It also holds EMIs, cards, goals, past months and what they own, so the kingdom is much richer. Use it when they have more than a list, or a sheet with another shape.

To fill in the budget sheet:

1. Ask what they already have: a sheet, a list, notes, statements they want to give you. Work from that. Then ask only for what is missing.
2. Copy it to `private/my-budget.xlsx` and fill it in (for example with Python and openpyxl). Keep the names of tabs and titles.
3. Ask in this order, one at a time, and skip what they do not have:
   - What comes in every month? Is EPF taken off before they get it? (Then: salary before EPF as *Income*, EPF as *Investment* named `EPF`.)
   - Loans and EMIs: name, amount, first and last month, due day. Does somebody pay them back for one?
   - Credit cards: name, due day, what they usually pay, always in full?
   - Fixed bills and family support.
   - SIPs and other investments.
   - Everyday spending: about how much a month?
   - Past months: how many do they want in the game? One row with the sum for everyday spending is enough there. One month is enough to begin.
   - Goals: daily limit, what should be left each month, emergency fund, investment milestone.
   - What they own and owe: gold and silver, funds, EPF, bank, FD, money borrowed. A trip or something else they save for?
4. Run `node tools/check.js private/my-budget.xlsx`. Mend every row it names. Then show the person the table of months it prints and ask whether it matches what they know. Do not go on before they say yes.
5. The person brings the file in: **My Excel file** at the first start, or later **Menu**, **Settings**, **Your numbers**, **Excel file**. If the app holds numbers already, they choose **Add to what is here** or **Replace everything**. Before the second one, let them press **Save a backup**. Replacing asks for their PIN, and **Earlier days** under **Menu**, **Safety** can undo it.

**They would rather go on in Google Sheets?** Then the sheet is imported there and attached with its link, see [docs/SHEET.md](docs/SHEET.md#attach-a-google-sheet). It has to be shared with *Anyone with the link* while it is read. Say so before they do it, and let them decide.

**No tools for files?** Then give the person the rows as a table for each tab, in the order of the titles, so they can paste them into the sheet.

What often goes wrong with amounts is in [docs/HELP.md](docs/HELP.md#an-amount-looks-wrong).

## Part 3: changing the app

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: what is where, the rules for changes, and the tests.
