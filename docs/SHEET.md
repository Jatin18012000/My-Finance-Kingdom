# Your sheet: Excel, Google Sheets and lists

You can type everything in the app. But when you have your numbers in a sheet already, or like sheets, bring it in. The app asks for it at the first start, and later under **Menu**, **Settings**, **Your numbers**.

| You have | Do this |
|---|---|
| a list of what you spent, or a statement from your bank | [Bring it in as it is](#a-list-of-your-own-or-a-bank-statement) |
| nothing yet, but want EMIs, goals and past months in the game from the first day | [Fill in our sheet](#our-sheet) |
| a Google Sheet that you go on using | [Attach it](#attach-a-google-sheet) |
| a sheet with another shape, for example months side by side | [Let an AI move the numbers](#let-an-ai-fill-it-in) |

**A sheet with your numbers is private.** Never put it into a public place, such as a public GitHub repository.

## A list of your own, or a bank statement

The app needs two things in each row: a **date** and an **amount**. Everything else is a bonus.

| Date | Item | Category | Amount |
|---|---|---|---|
| 02/12/2026 | Vegetables | | 320 |
| 05/12/2026 | Petrol | Bike | 900 |

- **The titles** can be in any order and have the usual names: *Date, Day, Txn Date, Value Date*, *Description, Item, Narration, Particulars, Details*, *Amount, Price, Cost*, *Debit, Withdrawal*, *Credit, Deposit*, *Category*, *Type*. Lines of text above them do no harm. A simple list without titles works too, when it has one column of dates and one of amounts.
- **Dates:** `3 Dec 2026`, `03/12/2026` (the day first), `2026-12-03`. When a list has dates such as `12/21/2026`, the app understands that the month comes first.
- **In or out?** From two columns (*Debit* and *Credit*), from `Dr` and `Cr`, from minus and plus, or from a column *Type*. When nothing says so, it counts as spent. Rows with "salary" become your income.
- **Category:** your own word, or the app finds one by the name: `swiggy` is Food, `petrol` is Fuel. You can change it with a tap later.
- **Several tabs**, for example one for each month, are all read. A row that stands in two tabs counts once.
- **Rows without a date or an amount**, such as a sum at the end, are left out. The app tells you which.

It must be an Excel file (`.xlsx`). From Google Sheets: **File**, **Download**, **Microsoft Excel**. From Numbers: **File**, **Export To**, **Excel**. A `.csv` or an old `.xls`: open it in Excel or Google Sheets and save it as `.xlsx`. A PDF does not work: most banks offer Excel as well.

**Every month a new statement?** Bring it in and choose **Add to what is here**. What is there already is not added twice.

**Two things to look out for.** Money you moved between your own accounts looks like spending: delete those entries. And if you bring in the statement of a credit card *and* the one of your bank, the payment of the card bill counts on top of the purchases: delete one of the two.

## Our sheet

[`my-finance-sheet.xlsx`](../public/sheet/my-finance-sheet.xlsx) is empty (open the link, then press the download sign). [`example.xlsx`](../public/sheet/example.xlsx) shows an invented household. It holds much more than a list: your EMIs, cards, goals, past months, and what you own.

Fill it in with Excel, Google Sheets or Numbers, save it as an Excel file, and bring it in with **My Excel file**. Or keep it in Google Sheets and [attach it](#attach-a-google-sheet).

Rules for every tab:

- A tab you do not need can stay empty or be deleted.
- Amounts are in rupees and always positive. The type says whether money comes in or goes out.
- Months look like `Dec 2026`, days like `3 Dec 2026` (or `03/12/2026`, the day first).
- Titles can stand in another order, and more columns do no harm. The names of the tabs and titles must stay as they are.
- Nothing is guessed. If a row cannot be understood, the app names the tab and the row and changes nothing.

## Attach a Google Sheet

Works with our sheet and with a list of your own. To use ours, open [sheets.google.com](https://sheets.google.com), press **Blank spreadsheet**, then **File**, **Import**, **Upload**, choose `my-finance-sheet.xlsx`, and **Replace spreadsheet**.

1. In your Google Sheet press **Share**.
2. Under **General access** change *Restricted* to **Anyone with the link**. *Viewer* next to it is right.
3. Press **Copy link**.
4. In the app choose **My Google Sheet**, paste the link, and press **Read my sheet**.

From now on you change your sheet as you like and tap **Refresh my sheet** in the menu of the app.

- What stands in the sheet wins. What left the sheet goes. What you typed in the app stays.
- The app only reads. It never writes into your sheet.
- **While it is shared, whoever has the link can see your sheet.** The link is long and nobody can guess it, but do not send it around. You can switch it back to *Restricted* after reading, and share it again before the next refresh.
- The file is fetched from Google by a server: the one of the website, your own computer, or your own cloud, depending on [where you use the app](../README.md#three-ways-to-use-it). It keeps nothing. You want nobody in between? Then use **File**, **Download**, **Microsoft Excel** and bring in the file.

## Let an AI fill it in

A sheet can look a thousand ways, and an AI is good at moving numbers from one shape into another. Give it your sheet, our empty sheet, and this text:

```text
Move the numbers from my sheet into the empty sheet my-finance-sheet.xlsx.
Keep the names of its tabs and titles exactly as they are. The tab "Start here" explains what goes where.
Do not guess: ask me about every amount, date or type you are not sure of, one question at a time.
Give me back an Excel file.
```

Remember that the AI then sees your numbers. If you do not want that, type them yourself.

## What goes into our sheet

**Settings.** Type into the column *Value*: daily limit a month, keep at least a month, emergency fund (saved and target), invested before this app, investment milestone, the % for each star, and today's price of gold and silver for one gram. What stays empty starts with a usual value.

**EMIs.** Every loan and EMI, also those that have ended.

| Title | What goes in |
|---|---|
| Name | Such as `Home loan`. Use the same name in *Month lines* |
| A month | The amount you pay every month |
| First month, Last month | The first and the last payment |
| Due day | 1 to 31, for reminders. Can stay empty |
| Paid back by | A name from *People*, if somebody gives you the money for it |
| Icon | One emoji. Can stay empty |

**Cards.** Name and due day. Never a card number.

**People.** Who sends you money every month, or whom you support: name, amount a month, *They send me* or *I send them*, what for, since which month.

**Limits.** The most you want to spend on one kind of thing in a month: `Food`, `3,000`.

**Month lines.** The heart of the sheet: one row for each thing in each month.

| Title | What goes in |
|---|---|
| Month | `Dec 2026` |
| Name | Such as `Salary`, `Rent`, `Axis card`, `Index fund SIP` |
| Amount | What it was in that month |
| Type | One of the nine types below |
| Paid in full | Only for card bills: `yes` or `no` |

| Type | For |
|---|---|
| Income | Salary, rent you receive, money somebody sends every month. Stars are measured against this |
| Extra money in | Bonus, refund, gift. Shown apart, it never raises the bar for the stars |
| Carried over | Money left from the month before, if you want to count it |
| EMI | Loans and EMIs, with the name from the tab *EMIs* |
| Card bill | What you paid for a credit card bill |
| Bill or support | Rent, electricity, phone, school, money for your family |
| Everyday spending | Food, travel, shopping. For past months one row with the sum is enough |
| One-off | A wedding, a repair, a trip |
| Investment | SIPs, funds, gold, PPF. **EPF** belongs here too, with the name `PF` or `EPF`. Then write the salary as it was before EPF was taken off |

**Entries.** Single amounts with their day, good for the month you are in: day, name, amount, type, kind (`Food`, `Groceries`, `Transport`, `Fuel`, `Shopping`, `Health`, `Fun`, `Other` or your own), paid with (`UPI`, `Cash`, `Card`), note.

- An empty type means *Everyday spending*.
- An EMI, bill, card, income or investment that also stands in *Month lines* with the same name is the same money and counts once. Write `on top of the month` as a note if it comes on top.
- *Paid with* `Card` shows the amount at once, but it counts when the card bill is paid. So nothing counts twice.
- `part payment` as a note: a card bill that was not paid in full.

**Treasury.** What you own, and money you owe to people. The app adds your EMIs by itself.

| What | Fill in |
|---|---|
| Gold, Silver | Grams, purity (24, 22, 18, 14 or 999, 925, 900, 800), paid, making charges and GST, since |
| Funds and shares | Worth today, paid |
| EPF PPF or NPS | Worth today, since (the day of that balance), and `yes` under *EPF grows by itself* if the EPF of later months should be added |
| Bank savings | Worth today |
| FD or RD | Paid, interest %, since, until |
| Money I owe | Worth today: what you still owe |

**Chests.** Things you save for: name, target, saved so far, by which month, icon.

## Is it right?

The app shows what it found before it uses anything. If you have the project on your computer, you can also check a file there. It is read exactly like in the app, and every month is shown: what came in, what was spent, invested and left, and the stars.

```bash
node tools/check.js private/my-budget.xlsx
```

Nothing is sent anywhere. In this project the folder `private/` and files called `my-….xlsx` are never uploaded to GitHub.
