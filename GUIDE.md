# My Finance Kingdom: the guide

You get your own app at your own web address. It works on every device with a browser, and all your devices show the same numbers. You type every amount yourself, or bring them in with a sheet: the app cannot see your email, your bank or your brokers.

It costs nothing. You need three free accounts: [GitHub](https://github.com/signup) keeps your copy of the app, [Supabase](https://supabase.com/dashboard/sign-up) keeps your numbers, and [Vercel](https://vercel.com/signup) gives the app its address. Sign up at Supabase and Vercel with your GitHub account, then there is no other password to remember.

**Do you have an AI that can help?** Give it the text from the [README](README.md#let-your-ai-do-it). It knows these steps.

## 1. Make your database

1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and press **New project**. Give it any name, let it make a database password, and choose a region near you, for India **South Asia (Mumbai)**. Leave everything else as it is. Wait until it is ready, about two minutes.
2. Open [`supabase/setup.sql`](supabase/setup.sql) here and copy all of it (the copy sign is at the top right of the file).
3. Open the [SQL Editor](https://supabase.com/dashboard/project/_/sql/new) of your project, paste everything and press **Run**. If it asks whether you are sure, press **Run this query**.
4. The answer is your **setup code**, such as `ABCD-EFGH-JKMN`. Write it down. It is good for seven days.

## 2. Put the app online

1. Press this button:

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FJatin18012000%2FMy-Finance-Kingdom&project-name=my-kingdom&repository-name=my-kingdom&env=SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SUPABASE_SECRET_KEY&envDescription=Three%20values%20from%20your%20own%20Supabase%20project&envLink=https%3A%2F%2Fgithub.com%2FJatin18012000%2FMy-Finance-Kingdom%2Fblob%2Fmain%2FGUIDE.md%232-put-the-app-online)

2. Vercel makes a copy of this project in your GitHub. Keep it **private**.
3. Vercel asks for three values. All of them come from your own Supabase project:

   | Vercel asks for | Where you find it |
   |---|---|
   | `SUPABASE_URL` | Open your project and copy the address from your browser, `https://supabase.com/dashboard/project/…`. The app finds the rest by itself. The project URL, `https://….supabase.co`, works too |
   | `SUPABASE_PUBLISHABLE_KEY` | [Settings, API Keys](https://supabase.com/dashboard/project/_/settings/api-keys): **Publishable key**, starts with `sb_publishable_` |
   | `SUPABASE_SECRET_KEY` | The same page: **Secret keys**, starts with `sb_secret_`. Never show this one to anybody and never paste it into a chat |

4. Press **Deploy**. After about a minute your app is online. Its address is on the project page under **Domains**.
5. Let your phone in. Vercel asks every visitor of a new project for a *Vercel* login first. Your app has its own login and PIN, and the page itself holds no numbers, so you do not need that. In your Vercel project open **Settings**, **Deployment Protection**, and under **Vercel Authentication** choose **Only Preview Deployments** (it may say *Legacy* in front) or switch it off. Then press **Save**.

If a value is wrong, the deployment stops and its log says which one. Correct it under **Settings**, **Environment Variables**, then press **Redeploy**.

## 3. Make your login and your PIN

1. Open your new address and press **First time here, or password forgotten?**
2. Type your email, a new password with 10 characters or more, and the setup code. Let your browser save the password.
3. Press **Create my login**, then choose a 4-digit PIN. Do not use the PIN of a bank card.

Only one login can exist. After yours, nobody else can make one, even if they know the address.

## 4. Install it on every device

Open the address, sign in with your email and password, and enter your PIN. Then:

| Device | How |
|---|---|
| iPhone and iPad, Safari | Share, then **Add to Home Screen**. If you do not see Share, it is behind the three dots |
| Mac, Safari | **File** at the top of the screen, then **Add to Dock** |
| Mac or Windows, Chrome or Edge | The install sign at the right end of the address bar |
| Android, Chrome | Three dots, then **Add to Home screen** or **Install app** |

You sign in once in each app. After that, the PIN is enough.

## 5. Fill in your kingdom

There are two ways. Both end in the same place.

**Little by little, in the app.** Open **Settings**: your EMIs, goals and limits, credit cards and people. Then press **Start** for this month and type what comes in and what is fixed.

**All at once, with the budget sheet.** Good when you have a list or a sheet already, or want your past months in the game from the first day.

1. Get the empty sheet: [`my-finance-sheet.xlsx`](public/sheet/my-finance-sheet.xlsx). The same file is in the app under **Settings**, **Backup and sheet**. [`example.xlsx`](public/sheet/example.xlsx) shows how it looks when it is filled in.
2. Fill it in with Excel, Google Sheets or Numbers, or let your AI do it. [What goes where](docs/SHEET.md).
3. In the app: **Settings**, **Backup and sheet**, **Bring in a sheet**. If a row needs a look, the app names it and changes nothing. Otherwise it tells you what it found, and you tap once more.

The sheet replaces everything that is in the app. So use it to begin with, and type new amounts in the app afterwards.

## 6. Every day

Type it as one line, such as `tea 20`, `petrol 500 card` or `auto 60 yesterday`, and press **Add**. The line below the box shows how the app understood it. Or press **Add an amount** and pick everything yourself. What you save on one device appears on the others by itself.

- **Nothing is counted twice.** If you add an EMI or a bill that is already in the month, the app asks **Is this the same money?** With yes it counts once.
- **Credit cards.** Mark what you buy with a card as **Card**. You see it at once under its kind, but it only counts when you add the card bill you pay.
- **A slip?** Tap the amount under **Entries** to change or delete it.
- **A new month.** On the first day the app offers to start it and copies the fixed lines.
- **Limits.** Under **Spending by Kind** you can set a limit for the kinds you want to watch, such as Food.
- **This week.** Three small quests every week, and a streak for every day on which you write something down.

## 7. The living kingdom

The fort is your money. Everything you see comes from the month on the screen.

| What you see | What it means |
|---|---|
| The palace | Your level. It grows at levels 3, 5, 7 and 10 |
| The golden dome | The vault: money left this month. Dark and smoking when it is under your target |
| The white hall | The Royal Treasury: everything you own. It grows at ₹1 lakh and ₹10 lakh |
| The bazaar and the fields | Daily spending, and your SIPs |
| Black tents by the shore | One camp for each EMI, with the months that are left. The longest loan is also the dragon |
| A white pavilion with a green flag | An EMI you have paid off |
| Houses, trees, a fountain, a temple | One more for every two stars |
| Rain, or clouds | A quest was lost, or the month is tight |

- **Look around.** Drag with one finger, zoom with two. On a computer: drag, and scroll to zoom. Tap **Fort** to go back.
- **Open a room.** Tap a building, or use the bar below. Pull the room up to see more, down to close it.
- **Travel in time.** Slide along the line at the edge. **▶** plays your story from the first month.
- **Too much for an old phone, or no battery left?** Open the menu and tap **Simple view**. It only changes this device. The address with `/?view=plain` at the end always opens the simple page.

## 8. The Royal Treasury

Everything you own, minus everything you owe, is your net worth.

- **Gold and silver.** Add each piece with its weight and purity, what you paid, and the making charges and GST in it. Then press **Gold and silver price** and type today's price for one gram of pure metal (24 K gold, 999 silver). A piece is worth its metal at that price plus the making charges you paid. Without a price it counts with what you paid.
- **Funds and shares.** Type today's total from your broker's app once a month, and what you put in.
- **EPF, PPF, NPS, bank, FD.** Type the balance. The EPF of later months can be added by itself. An FD grows with its interest.
- **What you owe.** The app adds the EMI months that are left (interest included, so for a home loan this is more than the bank's balance), what is on the card this month, and money you borrowed.

The treasury never changes a month. If you buy gold this month, also add the amount as an **Investment**, so the month knows where the money went. **Treasure Chests** are for your own goals, such as a trip.

## 9. Looking back

- **Report card.** What got better, what did not, and one tip. The app reminds you in the first days of the next month.
- **Year overview**, **Search all entries** and, in **Settings**, **Backup** and **Export to Excel**.
- **Put into my calendar** (under **Due**) saves a file with all due days and a reminder at 9 in the morning the day before.
- **Ask Muse** opens WhatsApp with your question and this month's numbers. Meta gets what you send. **See what is sent** shows it before you send it. Your treasury is never in it.

**Keep a backup.** The free plan of Supabase makes no backups. So from time to time open **Settings**, **Backup and sheet**, **Save a backup**, and keep the file in a private place. **Bring back a backup** replaces everything in the app with what is in the file.

## If something is wrong

| What you see | What to do |
|---|---|
| "Log in to Vercel" before your app opens | Do number 5 of step 2 |
| "The sample kingdom" at your own address | The app has no values yet. Add the three values in Vercel under **Settings**, **Environment Variables**, then **Deployments**, three dots, **Redeploy** |
| "Your database is still empty" | Do step 1 again: run `setup.sql` in the SQL Editor |
| "Supabase refused the … key" | Copy that key again from Supabase into Vercel, then **Redeploy** |
| "The setup code is not right" | Make a new one, see below |
| "Your Supabase project does not answer", or "No connection" although you are online | Open [your projects](https://supabase.com/dashboard/projects). If yours is paused, press **Resume project**. Nothing is lost |
| You forgot the PIN | Press **Forgot?**, sign in with your password and choose a new one |
| You forgot the password | Make a new setup code, then press **First time here, or password forgotten?** and use the same email |
| "Too many wrong tries" | Wait five minutes |
| The kingdom is slow or stays dark | Menu, **Simple view**, or open the address with `/?view=plain` |

**A new setup code.** Open the [SQL Editor](https://supabase.com/dashboard/project/_/sql/new) of your project, paste this line and press **Run**:

```sql
select kingdom_private.new_setup_code();
```

## Who can see your numbers

- Your amounts are stored in your own Supabase project. Vercel only sends out the empty app. Whoever made this project has no access to any of it.
- The database gives out nothing without your login **and** your PIN. Five wrong PINs close it for five minutes.
- The app locks itself after five minutes out of sight, or ten minutes without use.
- A device keeps only its login, never your amounts or your PIN. Lost a device? Set a new password with a setup code: that ends the login there within an hour, and the PIN protects it until then.
- Whoever gets into your Supabase, Vercel or GitHub account can reach the data. So turn on two-step verification there, and for the email you use.
- The letters come from Google Fonts. Google gets no amounts or names.

## What it costs

Nothing. Vercel Hobby and Supabase Free are enough for one person. Supabase puts free projects to sleep after a week with hardly any use, so the app wakes the database every day by itself.

## A new version

Your copy is your own and does not change by itself. To take over a newer version, ask your AI, or make a new copy with the button above and give it the same three values: your numbers stay in the database.

## For whoever changes the code

| Where | What |
|---|---|
| `public/` | The app. `rules.js` counts, `store.js` talks to Supabase, `app.js` draws the numbers and rooms, `sheet.js` reads the budget sheet, `excel.js` writes the Excel file |
| `public/sample.js`, `sample.json` | The sample kingdom, for as long as there is no database |
| `public/world.js`, `stage.js`, `jewels.js` | The 3D kingdom, its camera and films, and the 3D charts. They get finished numbers and count nothing |
| `public/world/` | Models and surfaces, made by the scripts in `models/`. See [models/README.md](models/README.md) |
| `supabase/setup.sql` | The database, with all its locks |
| `api/claim.js`, `api/awake.js` | Makes the only login or sets a new password, and the daily call that keeps the database awake |
| `tools/` | `build.js` joins the page to your database before every deployment, `check.js` reads a sheet like the app does, the others make the sample and the sheets |
| `tests/` | Invented data on a real Postgres engine and in a real browser |

```bash
cd tests && npm install && npm test
```

There is no framework and nothing to compile. To look at the app on your computer, open the sample kingdom with `npx serve public`. The screen tests need Playwright with Chromium and are skipped without it. `npm run test:app` leaves out the 3D kingdom, which takes longest: without a graphics card the browser draws it by hand.

The app is made for India: rupees, lakh and crore, EMI, SIP and EPF, and the days of India time. The words and rules for that are in `rules.js` and `app.js`.
