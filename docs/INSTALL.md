# Install My Finance Kingdom

You do not have to install anything to use it: [open the website](https://my-finance-kingdom.vercel.app), and it runs. This page shows how to make an app out of it on your phone, and how to run it on your own computer.

| I want it | Go to |
|---|---|
| on my iPhone, iPad or Android phone | [iPhone, iPad and Android](#iphone-ipad-and-android) |
| as an app on my Mac or PC, without a terminal | [The website as an app on a computer](#the-website-as-an-app-on-a-computer) |
| on my own computer, so that everything stays there | [Mac](#on-your-own-mac), [Windows](#on-your-own-windows-pc), [Linux](#on-your-own-linux-computer) |
| on my own computer **and** on my iPad or phone at home | first your computer, then [On your iPad and phone too](#on-your-ipad-and-phone-too) |
| with the same numbers on all devices, everywhere | [Your own private cloud](CLOUD.md) |

---

## iPhone, iPad and Android

There is no terminal on these devices, and you do not need one.

**iPhone and iPad**

1. Open **https://my-finance-kingdom.vercel.app** in **Safari**.
2. Press **Share** (the square with the arrow). If you do not see it, it is behind the three dots.
3. Press **Add to Home Screen**. You may have to scroll down, or press **View More** first. If there is a switch **Open as Web App**, leave it on. Press **Add**.
4. Close Safari. Start **My Kingdom** from your Home Screen, and only now choose how you want to begin.

The order matters: the app on your Home Screen and the page in Safari keep separate numbers. Safari also clears pages that you have not opened for a while, the app on the Home Screen is not affected by that.

**Android**

1. Open **https://my-finance-kingdom.vercel.app** in **Chrome**.
2. Press the three dots at the top, then **Add to Home screen** or **Install app**.
3. Start it from there.

Your numbers are now on this device only. [Save a backup](USING.md#backup) from time to time. With the backup you can also move to a new phone.

## The website as an app on a computer

Your numbers are then in this browser on this computer.

| Browser | How |
|---|---|
| Safari on a Mac | **File** at the top of the screen, then **Add to Dock** |
| Chrome or Edge | The install sign at the right end of the address bar |

---

## On your own Mac

About 5 minutes. You need it only once.

**1. Get Node.js.** This is the free program that runs the app. Open [nodejs.org](https://nodejs.org), download the version marked **LTS**, open the file and press **Continue** until it is done.

**2. Open the Terminal.** Press **⌘ and the space bar**, type `Terminal`, press Enter. A window with text appears. Here you type instead of clicking.

**3. Get the app and start it.** Copy these three lines, paste them into the Terminal with **⌘ V**, and press Enter:

```bash
git clone https://github.com/Jatin18012000/My-Finance-Kingdom.git
cd My-Finance-Kingdom
node start.js
```

The first time, your Mac may say that it needs the *command line developer tools*. Press **Install**, wait until it is done (it can take a while), then paste the three lines again. If you do not want that, [take the ZIP file](#without-git) instead.

**4. Your browser opens by itself.** Choose how you want to begin, and a PIN. If the browser does not open, go to **http://localhost:4100**

Leave the Terminal window open while you use the app. To stop it, press **Control and C** in that window.

## On your own Windows PC

About 5 minutes. You need it only once.

**1. Get Node.js and Git.** Press the Windows key, type `Terminal` (or `PowerShell`), press Enter. Paste these two lines and press Enter. Say yes when Windows asks:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```

If your Windows does not know `winget`, download both and click through: [Node.js](https://nodejs.org) (the version marked **LTS**) and [Git](https://git-scm.com/downloads).

**2. Close the window and open a new one.** Otherwise it does not know the new programs yet.

**3. Get the app and start it.** Paste these three lines and press Enter:

```powershell
git clone https://github.com/Jatin18012000/My-Finance-Kingdom.git
cd My-Finance-Kingdom
node start.js
```

**4. Your browser opens by itself.** Choose how you want to begin, and a PIN. If the browser does not open, go to **http://localhost:4100**

Leave the window open while you use the app. To stop it, press **Ctrl and C** in that window.

Next time you can also open the folder `My-Finance-Kingdom` and double-click **`start-windows.bat`**.

## On your own Linux computer

You need Git and Node.js 20 or newer. See what you have:

```bash
node --version
```

The version that comes with your Linux is often too old. [nodejs.org/en/download](https://nodejs.org/en/download) shows the lines for a newer one. Then:

```bash
git clone https://github.com/Jatin18012000/My-Finance-Kingdom.git
cd My-Finance-Kingdom
node start.js
```

## Without Git

1. Get [Node.js](https://nodejs.org), the version marked **LTS**, and install it.
2. Open [the project](https://github.com/Jatin18012000/My-Finance-Kingdom), press the green button **Code**, then **Download ZIP**. Unpack the file: on a Mac double-click it, on Windows right-click it and press **Extract All**.
3. **Windows:** open the folder and double-click **`start-windows.bat`**. If Windows says that it protected your PC, press **More info**, then **Run anyway**. It says this about every small program it does not know. You can open the file in Notepad first and read it.
4. **Mac:** open the Terminal, type `cd` and a space, drag the unpacked folder into the window, press Enter. Then type `node start.js` and press Enter.

---

## Every day after that

Open a terminal and type:

```bash
cd My-Finance-Kingdom
node start.js
```

Or double-click `start-windows.bat` (Windows) or `start-mac.command` (Mac, when you got the app with Git) in the folder.

| You type | It does |
|---|---|
| `node start.js` | Starts the app and opens it in your browser |
| `node start.js ipad` | The same, and your iPad and phone can open it too |
| `node start.js new-pin` | You forgot the PIN: your numbers stay, and you choose a new one |
| `node start.js help` | Shows everything else, for example another folder for your numbers |

## On your iPad and phone too

Your computer runs the app, and the other devices in the same Wi-Fi open it. All of them show the same numbers, at the same moment.

1. Start it on your computer once with `node start.js`, begin, and choose your PIN.
2. Stop it with **Ctrl and C** (**Control and C** on a Mac), and start it like this:

   ```bash
   node start.js ipad
   ```

3. If your computer asks whether *node* may accept connections, press **Allow**. On Windows tick **Private networks**.
4. The window now shows an address for your iPad, such as `http://192.168.1.20:4100`. Type it into Safari on the iPad, **with `http://` in front**. It shows a number already, but you do not need that one.
5. Press **Share**, then **Add to Home Screen**, and open it from there. From now on you always start it there.
6. Now it shows its own number with two digits and waits. Go to your computer and say that it is you: type the number into the window where the app runs and press Enter. Or open the app on the computer, where the question **Is that you?** comes up by itself.
7. Now enter your PIN on the iPad. It is known from now on and asks only for the PIN.

Good to know:

- Your computer has to be on, awake, and in the same Wi-Fi.
- The address can change when your router gives your computer a new number. The window always shows the right one. On a Mac it also shows one that ends in `.local`: use that, it stays.
- You did not ask for that number? Then somebody else in your Wi-Fi is at the gate. Press **That is not me**, or simply type nothing. Without the number nobody comes in, not even with your PIN.
- **Throw out** a device you no longer use: **Menu**, **Safety**, **Devices**.
- **Use this at home, not in a café or a hotel.** Strangers cannot come in, but in a Wi-Fi with strangers somebody could read along. For the way there, you want [your own private cloud](CLOUD.md).

## Where your numbers are

In the folder **`my-kingdom-data`** in your home folder, apart from the program. The window shows the exact place when you start.

| File | What it is |
|---|---|
| `kingdom.json` | Your numbers, the devices you have allowed, and the diary. They are not encrypted, just like any other document on your computer. Who can use your computer account could read them |
| `copies/` | One copy for each day you changed something, the last 30, and one from before every big change, the last 10 |

You want an older state back? In the app: **Menu**, **Safety**, **Earlier days**, **Go back**.

## A new version

With Git:

```bash
cd My-Finance-Kingdom
git pull
node start.js
```

Without Git: download the ZIP again, and delete the old program folder. Your numbers lie apart from it and stay.

You come from a version before January 2027? Then your iPad and phone ask to be allowed once, as in [step 6](#on-your-ipad-and-phone-too).

The website is always the newest version. There is nothing to do.

## Another computer

Install the app there. Then copy the folder `my-kingdom-data` into the home folder of the new computer, or save a backup here and choose **I have a backup** there.

## Take it away again

Delete the folder `My-Finance-Kingdom`. If you want your numbers gone too, delete `my-kingdom-data`. There is nothing else: the app writes nowhere else on your computer.

## When it does not work

| What you see | What to do |
|---|---|
| `node: command not found`, or *node is not recognized* | Node.js is not installed yet, or the window was open before you installed it. Close it, open a new one, and try again |
| `git: command not found`, or *git is not recognized* | The same for Git. Or [take the ZIP file](#without-git) |
| *Your Node.js is version …* | It is too old. Get the version marked **LTS** from [nodejs.org](https://nodejs.org) |
| *npm.ps1 cannot be loaded because running scripts is disabled* | Type `node start.js` instead of `npm start` |
| *destination path 'My-Finance-Kingdom' already exists* | You have it already. Type `cd My-Finance-Kingdom`, then `node start.js` |
| *My Finance Kingdom is running already* | It is open in another window. Use the address it shows |
| The iPad cannot open the address | Same Wi-Fi on both, and not the one for guests? Started with `node start.js ipad`? Typed with `http://` and the number at the end? A VPN on one of them switched off? The question of the firewall answered with **Allow**? |
| The iPad shows a number and waits | It wants to be allowed: type the number into the window on your computer, see [step 6](#on-your-ipad-and-phone-too) |
| *Not let in* | Somebody said no, nobody answered for half an hour, or there were ten wrong PINs in a row. Press **Ask again** |
| *The computer with your kingdom does not answer* | The app is not running on your computer any more, or the computer sleeps. Start it again |
| The kingdom is slow or stays dark | **Menu**, **Simple view**, or put `/?view=plain` behind the address |

More questions and answers are in [Help](HELP.md).
