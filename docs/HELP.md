# Help: questions and answers

- [Before you start](#before-you-start)
- [Who can see my numbers?](#who-can-see-my-numbers)
- [My numbers](#my-numbers)
- [When something is wrong](#when-something-is-wrong)

## Before you start

**Does it cost anything?**
No. All three ways to use it are free, and there is nothing to buy inside.

**Do I need an account?**
Not for the website, and not on your own computer. Only [your own private cloud](CLOUD.md) needs three free accounts.

**Can it read my bank account?**
No, and it never asks for a bank login. You type your amounts, or bring in a sheet or a statement you have downloaded yourself.

**Which device do I need?**
Any iPhone, iPad, Android phone, Mac or PC from the last years, with an up-to-date browser. On an old device, or to save the battery, open the menu and tap **Simple view**: the same numbers without the 3D world.

**Does it work without internet?**
On your own computer yes, except for a Google Sheet. The website needs internet to open, and after that your numbers are on your device.

**Another currency or language?**
Not yet. Amounts are in rupees, with lakh and crore, and the app speaks English. The sheet understands many ways to write a date.

**Can two people use it together?**
On your own computer and in your own cloud, everybody who knows the PIN sees and changes the same kingdom. On the website everybody has their own.

**Is it financial advice?**
No. It counts what you type and turns it into a game.

## Who can see my numbers?

| Where you use it | Where the numbers are | Who can get at them |
|---|---|---|
| The website | In this browser on your device, locked with your PIN or password | Whoever has your device **and** the PIN. Not the people who made the app: nothing is sent to them |
| Your own computer | In the folder `my-kingdom-data` on it | Whoever can use your account on that computer. Other devices in your Wi-Fi have to be allowed by you first, and need the PIN |
| Your own cloud | In your own Supabase database | Whoever has your login, a device that you have allowed **and** the PIN, or gets into your Supabase account |

- There is no tracking, no advertising and no statistics.
- The page is not allowed to talk to any other address. Your browser itself enforces that.
- **A Google Sheet** that you attach on the website is fetched from Google by the server of the website and handed to your browser. Nothing of it is kept. The link stays on your device.
- **Ask Muse** opens WhatsApp. Only then, and only what you see under **See what is sent**, goes to Meta.
- **A backup file** opens only with the password you chose for it. **An exported Excel file** is not locked, so keep it in a private place.

A PIN with 6 digits keeps away everybody who picks up your phone. It is no safe against an expert who copies the locked numbers from your unlocked device and lets strong computers try every PIN. So lock the device itself too. And if you want to be safe from that as well, use a long password instead of a PIN: **Settings**, **PIN or password**, **Change PIN**, **Use a password instead**.

## My numbers

**How do I get rid of the sample entries?**
**Menu**, **Settings**, **Your numbers**, **Reset to zero**. Or tap **These are sample entries** at the top.

**Can I undo Reset to zero, or a month I deleted?**
Yes: **Menu**, **Safety**, **Earlier days**, and there **Before a big change**. Press **Go back** twice.

**I forgot the password of my backup file.**
Then nobody can open this file, not even the people who made the app. Your numbers in the app are still there, so save a new one and keep its password in the password app of your phone.

**I lost my phone.**
On the website the numbers are locked with your PIN or password, and your backup brings them to the new phone. On your own computer and in your own cloud open **Menu**, **Safety**, **Devices** on another device and press **Throw out**.

**I began with one way. Can I change?**
Yes. Press **Save a backup** where you are now, and choose **I have a backup** where you want to go. This works in every direction: website, own computer, own cloud, a new phone.

**I typed something on my phone, and my computer does not show it.**
On the website each device keeps its own numbers. If you want the same on all of them, use [your own computer](INSTALL.md#on-your-ipad-and-phone-too) at home or [your own cloud](CLOUD.md) everywhere.

**The app on my iPhone Home Screen is empty, but in Safari everything is there.**
They keep separate numbers, that is how Apple built it. Save a backup in Safari and choose **I have a backup** in the app on the Home Screen. Then use only that one.

**Will an update delete my numbers?**
No. The website, `git pull` and a new ZIP file only change the program.

**I cleared my browser. Now the kingdom is empty.**
Then the numbers went with it, because they were only there. Your backup brings them back. If you do not have one, your sheet may help.

**My sheet is changed, but the app shows the old numbers.**
Tap **Refresh my sheet** in the menu. The app never reads it by itself. For an Excel file, bring the new file in.

**An amount is counted wrong.**
Look at the [table of what often goes wrong](#an-amount-looks-wrong) below.

## When something is wrong

| What you see | What to do |
|---|---|
| *Google does not let the app read this sheet yet* | In the sheet: **Share**, **General access**, **Anyone with the link** |
| *Google did not answer* | Try again in a moment. Or in the sheet: **File**, **Download**, **Microsoft Excel**, and bring in that file |
| *The app cannot read this file* | It must be an Excel file that ends in `.xlsx`, with a date and an amount in each row, or our sheet. A `.csv`, `.xls` or a PDF does not work. Open it in Excel or Google Sheets and save it as `.xlsx` |
| *One thing needs a look*, and a tab with a row | Correct this row in the sheet and choose the file again. Until then nothing is changed |
| *Your numbers can only be locked at an address that starts with https* | Open the app at an address with `https://`, or [on your own computer](INSTALL.md) |
| *This browser does not keep anything* | You are in a private window, or the device is full |
| *Too many wrong tries* | Wait the time it says. It gets longer with every further wrong try |
| The app asks for the PIN again and again | It locks itself after one minute away, or five minutes without a touch. Before something big it asks once more. That is on purpose |
| All amounts are dots | They are hidden. Tap the eye at the top right |
| *One more step*, and a number with two digits | This device is new. [Allow it on another one](USING.md#a-new-device) |
| *Five wrong tries in a row* at the top | Somebody typed wrong PINs. Was it you? Then press **OK**. If not, **Menu**, **Safety** shows on which device |
| I forgot the PIN | [Three ways, depending on where you use it](USING.md#the-pin) |
| The kingdom is slow, dark or does not appear | **Menu**, **Simple view**, or put `/?view=plain` behind the address |
| Only lists, and no 3D kingdom | Press **Show the living 3D kingdom** at the end of the page. If it does not appear, load the page again, best with a better connection |
| *We're verifying your browser*, or *Vercel Security Checkpoint* | The company that hosts the website checks now and then whether a visitor is a person. Wait a few seconds, or load the page again |
| *The gate stays closed? Please load the page again* | Part of the page got lost on the way. Load it again, best with a better connection |
| Something with the terminal, or the iPad does not find my computer | [When it does not work](INSTALL.md#when-it-does-not-work) |
| Something with Supabase or Vercel | [When something is wrong](CLOUD.md#when-something-is-wrong) |

### An amount looks wrong

| It looks like this | Because |
|---|---|
| An EMI counts twice, or its camp is missing | The name in the month and in **Settings** (or in *Month lines* and *EMIs* of the sheet) must be the same |
| A month shows far too much spending | Purchases with a credit card *and* the card bill are both counted. Mark the purchases as **Card** |
| Money moved between my own accounts looks like income or spending | Leave it out. It is still your money |
| Too few stars in a month with a bonus | A bonus or refund is **Extra money in**, not **Income** |
| My home loan makes the net worth very negative | The app counts all payments that are left, with interest. That is more than the balance at the bank |

**Still stuck?** [Open an issue](https://github.com/Jatin18012000/My-Finance-Kingdom/issues) and say what you did, what you saw, and which device and browser you use. Everybody can read it, so **never post your numbers, your sheet, a backup or a screenshot with real amounts**.
