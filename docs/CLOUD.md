# Your own private cloud

The same numbers on your iPhone, iPad and computer, wherever you are. You get your **own** copy of the app: your own web address, your own database, your own login and PIN. Nobody else can open it, not even the people who made this project.

It costs nothing, takes about 20 minutes, and you need no card and no code. You need three free accounts: [GitHub](https://github.com/signup) keeps your copy of the app, [Supabase](https://supabase.com/dashboard/sign-up) keeps your numbers, and [Vercel](https://vercel.com/signup) gives the app its address. Sign up at Supabase and Vercel with your GitHub account, then there is no other password to remember.

**You only want to use it on one device?** Then you need none of this: [just open the website](https://my-finance-kingdom.vercel.app).

**You have an AI that can help?** Give it the text from the [front page](../README.md#let-an-ai-help-you) and say that you want your own private cloud. It knows these steps.

## 1. Make your database

1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and press **New project**. Give it any name, let it make a database password, and choose a region near you, for India **South Asia (Mumbai)**. Leave everything else as it is. Wait until it is ready, about two minutes.
2. Open [`supabase/setup.sql`](../supabase/setup.sql) here and copy all of it (the copy sign is at the top right of the file).
3. Open the [SQL Editor](https://supabase.com/dashboard/project/_/sql/new) of your project, paste everything and press **Run**. If it asks whether you are sure, press **Run this query**.
4. The answer is your **setup code**, such as `ABCD-EFGH-JKMN`. Write it down. It is good for seven days.

## 2. Put the app online

1. Press this button:

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FJatin18012000%2FMy-Finance-Kingdom&project-name=my-kingdom&repository-name=my-kingdom&env=SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SUPABASE_SECRET_KEY&envDescription=Three%20values%20from%20your%20own%20Supabase%20project&envLink=https%3A%2F%2Fgithub.com%2FJatin18012000%2FMy-Finance-Kingdom%2Fblob%2Fmain%2Fdocs%2FCLOUD.md%232-put-the-app-online)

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
3. Press **Create my login**, then choose a PIN with 6 digits. Do not use the PIN of a bank card. If you want more, press **Use a password instead**.

This first device needs no permission. Every later one does, see [step 5](#5-install-it-on-every-device).

Only one login can exist. After yours, nobody else can make one, even if they know the address.

Now the kingdom is empty and asks how you want to fill it. You used the website or your own computer before? Save a backup there and choose **I have a backup** here.

## 4. Make it even safer

Three minutes that are worth it. Open **Menu**, **Safety**:

1. **Second key**, **Set up.** An app on your phone then shows a new code every 30 seconds, and a login needs it. A stolen password alone is worth nothing any more. On an iPhone that app is there already, it is called **Passwords**. Google Authenticator works too. You type the code once on each device.
2. **Messages**, **Turn on.** Your phone tells you when a new device wants to come in, after five wrong PINs, and when your password changes. Never an amount. On an iPhone this works only in the app on the Home Screen, so do [step 5](#5-install-it-on-every-device) there first.
3. **Backup file**, **Save one.**

## 5. Install it on every device

Open the address and sign in with your email and password. The new device shows a number with two digits. Type that number on a device that is in already: the question **Is that you?** comes up there by itself. Then enter your PIN, and:

| Device | How |
|---|---|
| iPhone and iPad, Safari | Share, then **Add to Home Screen**. If you do not see Share, it is behind the three dots |
| Mac, Safari | **File** at the top of the screen, then **Add to Dock** |
| Mac or Windows, Chrome or Edge | The install sign at the right end of the address bar |
| Android, Chrome | Three dots, then **Add to Home screen** or **Install app** |

You sign in once in each app. After that, the PIN is enough. Only after seven days without use a device asks for email and password again.

No other device at hand? Press **Use a setup code instead** and type a [new one](#when-something-is-wrong).

## When something is wrong

| What you see | What to do |
|---|---|
| "Log in to Vercel" before your app opens | Do number 5 of [step 2](#2-put-the-app-online) |
| The app asks "How do you want to start?" and not for your login | It has no values yet, so it keeps numbers on the device only. Add the three values in Vercel under **Settings**, **Environment Variables**, then **Deployments**, three dots, **Redeploy** |
| "Your database is still empty" | Do [step 1](#1-make-your-database) again: run `setup.sql` in the SQL Editor |
| "Supabase refused the … key" | Copy that key again from Supabase into Vercel, then **Redeploy** |
| "The setup code is not right" | Make a new one, see below |
| A number, and "Waiting for your other device" | Open the app on a device that is in already. If the question does not come up there, press **Menu**, **Refresh** or look at the notices at the top. After half an hour without an answer, sign in again |
| "Your Supabase project does not answer", or "No connection" although you are online | Open [your projects](https://supabase.com/dashboard/projects). If yours is paused, press **Resume project**. Nothing is lost |
| You forgot the PIN | Press **Forgot?**. A device that is still open can allow a new one, or a new setup code does, see below |
| "Your database needs the newest version", or "can do more" | Do [A new version](#a-new-version), number 2 |
| Your phone with the second key is gone | Make a new setup code, press **First time here, or password forgotten?**, tick **I no longer have my authenticator app**, and use the same email |
| "The app does not have its secret key yet" | Add `SUPABASE_SECRET_KEY` in Vercel, then **Redeploy** |
| You forgot the password | Make a new setup code, then press **First time here, or password forgotten?** and use the same email |

**A new setup code.** Open the [SQL Editor](https://supabase.com/dashboard/project/_/sql/new) of your project, paste this line and press **Run**:

```sql
select kingdom_private.new_setup_code();
```

## Who can see your numbers

- Your amounts are stored in your own Supabase project. Vercel only sends out the empty app. Whoever made this project has no access to any of it.
- The database gives out nothing without your login, a device that you have allowed, **and** your PIN. With the second key a login needs a code from your phone as well. Five wrong PINs close it for five minutes, then for longer and longer, and the tenth in a row throws the device out.
- Your password alone can neither replace the PIN nor let a new device in. That needs a device of yours that is open, or a setup code from your own Supabase project.
- A device keeps only its login, never your amounts or your PIN. **Lost a device?** On another one open **Menu**, **Safety**, **Devices** and press **Throw out**. No other one left? Set a new password with a setup code: that ends the login on every device at once.
- The messages to your phone go through Apple, Google or Mozilla, but locked so that only your phone can read them.
- Whoever gets into your Supabase, Vercel or GitHub account can reach the data. So turn on two-step verification there, and for the email you use.

**Keep a backup.** The free plan of Supabase makes none. The app keeps the [last 30 days](USING.md#earlier-days) in your database, but that does not help when the whole project is gone. So save a backup file once a month, the app reminds you.

## What it costs

Nothing. The free plans of Vercel (Hobby) and Supabase are enough for one person. Supabase puts free projects to sleep after a week with hardly any use, so the app wakes the database every day by itself.

## A new version

Your copy is your own and does not change by itself. To take over a newer version:

1. Ask your AI, or make a new copy with the button above and give it the same three values.
2. Copy the newest [`supabase/setup.sql`](../supabase/setup.sql), paste it into the [SQL Editor](https://supabase.com/dashboard/project/_/sql/new) of your project and press **Run**, like the first time. If it asks whether you are sure, press **Run this query**. Your numbers, your login and your PIN stay as they are, and the devices that are signed in stay in.

Save a backup in the app before, as before every change. In this order, first the app and then the database, everything goes on working in between.
