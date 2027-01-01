<div align="center">

# My Finance Kingdom

**Your money as a living Indian fort.**<br>
Save, and your palace grows. Pay off an EMI, and its war camp burns down.

<img src="docs/opening.webp" width="300" alt="The first start: tap Sample entries, each digit of the PIN lights a lamp, the spiked gate opens, and the camera flies up to the palace">

### [▶ Open it now](https://my-finance-kingdom.vercel.app)

Free. No account, nothing to install, no ads.<br>
iPhone, iPad, Android, Mac and Windows.

</div>

Most budget apps are lists. This one is a place. Your salary, bills, EMIs, SIPs and savings become a 3D kingdom that you can fly through, and one look tells you how the month is going.

<img src="docs/iphone.webp" alt="Four iPhone screens: the first start, the kingdom with numbers over its buildings, the ring of gems that shows where the money went, and the treasure room">

- **The kingdom is your money.** Clear sky in a good month, clouds when it gets tight, a storm when a quest is lost. The sun follows your real clock.
- **EMIs are armies.** One war camp for each, with the months that are left. The longest loan is a dragon.
- **Charts you want to look at.** Savings are towers of gold coins, spending is a ring of gems, everything you own is a treasure room.
- **One line is enough.** Type `tea 20` or `petrol 500 card`, done. Nothing counts twice, not even what you buy with a credit card.
- **Made for India.** Rupees and lakh, EMI, SIP, EPF, gold by weight and purity.

## Start in one minute

[Open it](https://my-finance-kingdom.vercel.app). The first time, it asks how you want to begin:

| | |
|---|---|
| 🏰 **Sample entries** | An invented household, so everything is full of life at once. Look around, then press **Reset to zero** and begin with your own numbers |
| 📗 **My Excel file** | [Our sheet](public/sheet/my-finance-sheet.xlsx), a list of your own, or a statement from your bank |
| 📄 **My Google Sheet** | Paste its link. Change something in the sheet later, tap **Refresh my sheet**, done |
| ✏️ **From zero** | Type everything yourself, little by little |

Then you choose a PIN with 6 digits, or a password, and the gate opens. Changed your mind? **Menu**, **Settings**, **Your numbers** has all of these again, and **Reset to zero**.

<img src="docs/start.webp" alt="Four iPhone screens: how to share a Google Sheet, what was found in a sheet, the settings for your numbers, and Reset to zero">

## Three ways to use it

All three are free and show the same kingdom. You can change later: a backup from one works in the others.

| | Good for | Where your numbers are | It takes |
|---|---|---|---|
| **1. Just open it** | Most people | On your device, locked with your PIN or password | Nothing. [Open it](https://my-finance-kingdom.vercel.app) |
| **2. On your own computer** | A laptop at home, and an iPad or a phone in the same Wi-Fi | In a folder on your computer | 5 minutes, [see below](#install-it-on-your-own-computer) |
| **3. Your own private cloud** | The same numbers on all your devices, everywhere | In your own database | 20 minutes and three free accounts, [step by step](docs/CLOUD.md) |

## Install it on your own computer

You need [Node.js](https://nodejs.org) (take the one marked **LTS**) and [Git](https://git-scm.com/downloads). Then open a terminal, paste these three lines and press Enter:

```bash
git clone https://github.com/Jatin18012000/My-Finance-Kingdom.git
cd My-Finance-Kingdom
node start.js
```

Your browser opens by itself. That is all: no packages, no settings, and your numbers stay on your computer.

| Later you type | To |
|---|---|
| `node start.js` | start it again |
| `node start.js ipad` | open it on your iPad and phone too, in the same Wi-Fi. You allow each one once |
| `git pull` | get the newest version. Your numbers are kept apart and stay |

**Never used a terminal, or no Git?** [The installation guide](docs/INSTALL.md) shows every click on a Mac, on Windows and on Linux, also with a double click instead of a terminal.

## On iPad, iPhone and Android

They have no terminal, and you do not need one. Open the [website](https://my-finance-kingdom.vercel.app) in Safari, press **Share**, then **Add to Home Screen**, and start it from there. On Android use Chrome and **Add to Home screen**. It fills the whole screen and feels like any other app. [More about this](docs/INSTALL.md#iphone-ipad-and-android).

<img src="docs/mac.webp" alt="The kingdom on a Mac: the fort by the lake, with hills, a dragon and two war camps">

All pictures show an invented household.

## Private by design

- **Your numbers stay with you.** On the website they never leave your device, and they are locked with your PIN or password. There is no tracking, no advertising and no account.
- **It never asks for a bank login, a card number or an OTP.** You type every amount yourself, or bring in a sheet.
- **One exception, only if you want it:** a Google Sheet is fetched for you by the server of the website, which keeps nothing. If you do not like that, download the sheet as an Excel file and bring that in.
- **It is attacked on purpose.** With every change, and once a week, more than a thousand attacks run against a copy of the app. [What it promises, and what it cannot](SECURITY.md).
- **It looks after the door.** It locks itself when you leave it for a minute, one tap hides every amount, and something big asks for your PIN again. The last 30 days are kept, so a mistake can be undone. Where several devices share your numbers, a new one has to be allowed by you first. [All of it](docs/USING.md#safety).
- **Everything can be read.** The whole program is here. [Who can see what](docs/HELP.md#who-can-see-my-numbers).

<img src="docs/safety.webp" alt="Four iPhone screens: all amounts hidden with one tap, a new iPad that asks to come in, the page Safety with what protects you, and the earlier days you can go back to">

Because nobody else has your numbers, nobody else can bring them back. So save a backup from time to time. The file is locked with a password you choose, and the app reminds you once a month.

## All the instructions

| Where | What |
|---|---|
| [Install](docs/INSTALL.md) | Mac, Windows, Linux, iPad, iPhone, Android. Updates, another computer, taking it away again |
| [Play](docs/USING.md) | Every day, the kingdom, the treasury, backup, safety, PIN and Reset to zero |
| [Your sheet](docs/SHEET.md) | Excel, Google Sheets, your own list, bank statements |
| [Your own private cloud](docs/CLOUD.md) | The same numbers on all your devices, everywhere |
| [Help](docs/HELP.md) | Questions, answers, and what to do when something is wrong |
| [AGENTS.md](AGENTS.md) | For the AI that helps you |
| [Changing the code](CONTRIBUTING.md) | What is where, and the tests |

## Let an AI help you

Copy this to an AI you use. One that can work with files, such as Claude Code, does most of it by itself. A chat AI tells you where to click.

```text
Help me use My Finance Kingdom, a free app that shows my monthly budget as a kingdom.
The project is https://github.com/Jatin18012000/My-Finance-Kingdom
Read the file AGENTS.md there first and follow it.
I am not a programmer: ask me one question at a time and tell me exactly where to click.
First help me choose where to run it. Then help me fill in the budget sheet with my numbers.
Keep my numbers, passwords and keys out of every public place.
```

## Licence

[MIT](LICENSE): use it, change it, share it, for free. The 3D models are made by the scripts in [`models/`](models/README.md), nothing in them is bought or copied. The libraries in `public/vendor/` and the letters in `public/fonts/` have licences of their own, which lie next to them.

It is a game around your budget, not financial advice.
