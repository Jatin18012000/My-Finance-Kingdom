# The budget sheet

[`my-finance-sheet.xlsx`](../public/sheet/my-finance-sheet.xlsx) is empty, [`example.xlsx`](../public/sheet/example.xlsx) shows an invented household. Fill it in with Excel, Google Sheets or Numbers, or let your AI do it. Save it as an Excel file (`.xlsx`) and bring it into the app under **Settings**, **Backup and sheet**, **Bring in a sheet**.

**It holds your private numbers. Never put it into a public place.** In this project the folder `private/` and files called `my-….xlsx` are never uploaded.

## Rules for every tab

- A tab you do not need can stay empty or be deleted.
- Amounts are in rupees and always positive. The type says whether money comes in or goes out.
- Months look like `Dec 2026`, days like `3 Dec 2026` (or `03/12/2026`, the day first).
- Titles can stand in another order, and more columns do no harm. The names of the tabs and titles must stay as they are.
- Nothing is guessed. If a row cannot be understood, the app names the tab and the row and changes nothing.

## The tabs

**Settings.** Type into the column *Value*: daily limit a month, keep at least a month, emergency fund (saved and target), invested before this app, investment milestone, the % for each star, and today's price of gold and silver for one gram. What stays empty starts with a usual value.

**EMIs.** Every loan and EMI, also those that have ended.

| Title | What goes in |
|---|---|
| Name | Such as `Home loan`. Use exactly the same name in *Month lines* |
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

```bash
node tools/check.js private/my-budget.xlsx
```

This reads the file exactly like the app and shows every month: what came in, what was spent, invested and left, and the stars. It names every row that needs a look. Nothing is sent anywhere.
