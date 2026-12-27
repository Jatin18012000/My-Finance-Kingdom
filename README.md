<div align="center">

# My Finance Kingdom

**Your monthly budget as a living Indian fort.**<br>
Save, and your palace grows. Pay off an EMI, and its war camp burns down.

<img src="docs/opening.webp" width="300" alt="Each digit of the PIN lights a lamp, the spiked gate opens, and the camera flies up to the palace">

**[Look around in the sample kingdom](https://my-finance-kingdom.vercel.app)**<br>
Type any four digits. The household in it is invented, and nothing you type is kept.

</div>

A free budget app for iPhone, iPad, Android, Mac and Windows. You get your **own** copy: your own web address, your own database, your own login and PIN. Nobody else can open it, not even the people who made this project.

<img src="docs/iphone.webp" alt="Four iPhone screens: the gate with the PIN, the kingdom with numbers over its buildings, the ring of gems that shows where the money went, and the treasure room">

- **The kingdom is your money.** Clear sky in a good month, clouds when it gets tight, a storm when a quest is lost. The sun follows your real clock.
- **EMIs are armies.** One war camp for each, with the months that are left. The longest loan is a dragon.
- **Charts you want to look at.** Savings are towers of gold coins, spending is a ring of gems, everything you own is a treasure room.
- **One line is enough.** Type `tea 20` or `petrol 500 card`, done. Nothing counts twice, not even card purchases.
- **Made for India.** Rupees and lakh, EMI, SIP, EPF, gold by weight and purity.

<img src="docs/mac.webp" alt="The kingdom on a Mac: the fort by the lake, with hills, a dragon and two war camps">

All pictures show an invented household.

## Get your own

It costs nothing and takes about 20 minutes. You need no card and no code.

### Let your AI do it

Copy this to an AI you use. One that can work with files and accounts, such as Claude Code, does most of it by itself. A chat AI tells you where to click.

```text
Help me set up my own My Finance Kingdom, a free budget app that only I can open.
The project is https://github.com/Jatin18012000/My-Finance-Kingdom
Read the file AGENTS.md there first and follow it.
I am not a programmer: ask me one question at a time and tell me exactly where to click.
First help me put my own private copy online. Then help me fill in the budget sheet with my numbers.
Keep my numbers, passwords and keys out of every public place.
```

### Or do it yourself

1. **Database.** Make a free [Supabase](https://supabase.com/dashboard) project, paste [`supabase/setup.sql`](supabase/setup.sql) into its [SQL Editor](https://supabase.com/dashboard/project/_/sql/new) and press **Run**. The answer is your setup code.
2. **App.** Press the button. It makes your private copy and asks for three values from Supabase.

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FJatin18012000%2FMy-Finance-Kingdom&project-name=my-kingdom&repository-name=my-kingdom&env=SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SUPABASE_SECRET_KEY&envDescription=Three%20values%20from%20your%20own%20Supabase%20project&envLink=https%3A%2F%2Fgithub.com%2FJatin18012000%2FMy-Finance-Kingdom%2Fblob%2Fmain%2FGUIDE.md%232-put-the-app-online)

3. **Login.** Open your new address, use the setup code once, and choose your PIN. If Vercel asks for its own login first, [one switch](GUIDE.md#2-put-the-app-online) turns that off.
4. **Your numbers.** Type them in the app, or fill in the [budget sheet](public/sheet/my-finance-sheet.xlsx) ([example](public/sheet/example.xlsx)) and bring it in.

**[The guide](GUIDE.md)** shows every step, every click, and what to do when something is wrong.

## Private by design

- Your numbers lie in your own database. There is no other server, no tracking and no advertising.
- It opens only with your login **and** your PIN. Only one login can ever exist.
- It never asks for a bank login, a card number or an OTP. You type every amount yourself.

## What is in here

| Where | What |
|---|---|
| [GUIDE.md](GUIDE.md) | Set up, everyday use, and help |
| [docs/SHEET.md](docs/SHEET.md) | What goes into the budget sheet |
| [AGENTS.md](AGENTS.md) | The instructions for your AI |
| `public/`, `api/`, `supabase/` | The app, its two server functions and its database |
| [`models/`](models/README.md) | The scripts that build the 3D kingdom. Nothing in it is bought or copied |
| `tests/` | Tests with invented data |

[MIT licence](LICENSE): use it, change it, share it. The libraries in `public/vendor/` have [their own](public/vendor/LICENSES.txt).
