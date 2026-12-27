# For the AI that helps with My Finance Kingdom

A person wants their own copy of this app: their own database, address, PIN and numbers. You help them get there. They may never have written code, so do the technical part yourself wherever you can, and explain the rest click by click.

## How to talk to them

- One question at a time, in plain words and in their language. Offer choices where you can.
- Say what you are about to do before you do it, and what they will see afterwards.
- Do not guess an amount, a date or a type. Ask.

## What must never happen

- **Their numbers never go into a public place.** Work in the folder `private/` (git ignores it, and `my-*.xlsx` too). Never commit a filled-in sheet, a backup or a screenshot with real amounts. Check that their copy of the repository is private.
- **`SUPABASE_SECRET_KEY` never goes into the page, the repository or the chat.** The person pastes it straight into Vercel. If they paste it to you by mistake, tell them to make a new one in Supabase (Settings, API Keys) and to delete the old one.
- Never ask for their PIN, the password of the app, a card number, a bank login or an OTP. The app needs none of them.
- Do not weaken the locks in `supabase/setup.sql` or the headers in `vercel.json` to make something work.

## Part 1: their own app

[GUIDE.md](GUIDE.md), steps 1 to 4, is the way for a person who clicks. Follow it with them. If you have tools for Supabase, Vercel or GitHub, you can do most of it:

1. **Database.** A new Supabase project (ask before you create one, the free plan has a limit). Run all of `supabase/setup.sql` once. Its last answer is the setup code, good for seven days: give it to the person. A new one: `select kingdom_private.new_setup_code();`
2. **App.** A private copy of this repository, joined to a Vercel project. Framework: other. No root directory, no build settings: `vercel.json` has them. Three environment variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. The names of Vercel's own Supabase integration are understood too, see `tools/settings.js`. A wrong value stops the build, and the log says which one.
   New Vercel projects put Vercel's own login in front of the `….vercel.app` address ("Vercel Authentication"). The app has its own login and PIN, so the production address must be open, or the person's phone is locked out: Settings, Deployment Protection, **Only Preview Deployments**. With the API: `ssoProtection.deploymentType` = `prod_deployment_urls_and_all_previews`.
3. **Login.** The person opens the address, presses **First time here, or password forgotten?**, and types email, a new password and the setup code. Then they choose a PIN. This part is theirs alone.

Without any values the app shows the sample kingdom. That is the quickest way to show somebody what they will get: `npx serve public`, any four digits as PIN.

**It works when:** the address opens without a Vercel login, also in a private window, it asks for the app's own login and not for "any four digits", the person can create the login, and `/api/awake` answers `{"database":"awake"}`.

## Part 2: their numbers

The way in is the budget sheet. [docs/SHEET.md](docs/SHEET.md) says what goes into every tab.

1. Ask what they already have: a sheet, a list, notes, bank or card statements they want to give you. Work from that. Then ask only for what is missing.
2. Copy `public/sheet/my-finance-sheet.xlsx` to `private/my-budget.xlsx` and fill it in (for example with Python and openpyxl). Keep the names of tabs and titles.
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
5. The person brings the file into the app: **Settings**, **Backup and sheet**, **Bring in a sheet**. It replaces everything in the app, so if the app already holds numbers, let them press **Save a backup** first.

**No tools for files?** Then give the person the rows as a table for each tab, in the order of the titles, so they can paste them into the sheet.

## What often goes wrong

| It looks like this | Do this |
|---|---|
| An EMI counts twice, or its camp is missing | The name in *Month lines* and in *EMIs* must be the same |
| A month shows far too much spending | Card purchases and the card bill are both counted. Purchases belong into *Entries* with *Card* under *Paid with* |
| Money moved between their own accounts looks like income or spending | Leave it out |
| Stars are too low in a month with a bonus | A bonus or refund is *Extra money in*, not *Income* |
| A home loan makes the net worth very negative | That is right: the app counts all payments that are left, with interest |

## Part 3: changing the app

- Read the table "For whoever changes the code" in GUIDE.md. Amounts are counted only in `public/rules.js`, and the same rules stand in `supabase/setup.sql` for saving.
- Tests: `cd tests && npm install && npm test`. They run on invented data. Every change needs them green, and a new rule needs a new test.
- The page has a strict security policy: no code inside the HTML, no outside scripts. Everything it needs lies in `public/`.
- `setup.sql` is for a new database. A database that is in use needs its own small SQL for a change, and a backup before it.
- `public/sample.json`, both sheets and the pictures hold an invented household. Keep it that way.
