"""Writes the two budget sheets: public/sheet/my-finance-sheet.xlsx (empty) and public/sheet/example.xlsx (the invented household of public/sample.json).
The app reads them with public/sheet.js. The titles here and the words there belong together, tests/sheet.test.js checks that.

    pip install openpyxl
    node tools/make-sample.js && python tools/make_sheets.py
"""
import datetime, json, pathlib
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.properties import PageSetupProperties

HERE = pathlib.Path(__file__).resolve().parent.parent
MONEY = r'[>=10000000]##\,##\,##\,##0.##;[>=100000]##\,##\,##0.##;#,##0.##'  # 12,34,567 as in India
MONEY0 = r'[>=10000000]##\,##\,##\,##0;[>=100000]##\,##\,##0;#,##0'
TYPES = dict(income='Income', bonus='Extra money in', carry='Carried over', emi='EMI', card='Card bill', bill='Bill or support', daily='Everyday spending', oneoff='One-off', invest='Investment')
OWNS = dict(gold='Gold', silver='Silver', funds='Funds and shares', pf='EPF PPF or NPS', bank='Bank savings', fd='FD or RD', owe='Money I owe')
KINDS = ['Food', 'Groceries', 'Transport', 'Fuel', 'Shopping', 'Health', 'Fun', 'Other']
PAID = dict(upi='UPI', cash='Cash', card='Card')
INK, GOLD, PALE, LINE = '0B3B2C', 'F2D184', 'F4F8F5', 'C9DDD2'

SETTINGS = [('dailyLimit', 'Daily limit a month', 'The most you want to spend on everyday things in one month. This is the market quest.'),
            ('vaultTarget', 'Keep at least a month', 'What should be left at the end of the month. This is the vault quest.'),
            ('emergencySaved', 'Emergency fund saved', 'What you have put aside for bad days.'), ('emergencyTarget', 'Emergency fund target', 'Three to six months of your costs is a good start.'),
            ('investBefore', 'Invested before this app', 'What you had invested before the first month in this sheet.'), ('investTarget', 'Investment milestone', 'The amount you want to reach with your investments.'),
            ('star1', '1 star from %', 'The share of your regular income to save for the first star. 10 is usual.'), ('star2', '2 stars from %', '20 is usual.'), ('star3', '3 stars from %', '30 is usual.'),
            ('gold', 'Gold price for 1 gram', "Today's price of pure gold (24 K). Only if you own gold."), ('silver', 'Silver price for 1 gram', "Today's price of pure silver (999). Only if you own silver.")]
START = [('Settings', 'Your limits and goals. What you leave empty starts with a usual value.'), ('EMIs', 'Every loan and EMI, also those that have ended. Each one becomes a war camp in front of your fort.'), ('Cards', 'The names of your credit cards and the day the bill is due. Never a card number.'),
         ('People', 'People who send you money every month, or whom you support.'), ('Limits', 'A limit for a kind of spending, such as Food. Only where you want one.'), ('Month lines', 'The heart of the sheet: what came in and went out in every month, one row for each thing. Twelve months are great, one is enough.'),
         ('Entries', 'Single amounts with their day. Good for this month. You can also type them in the app later.'), ('Treasury', 'What you own and what you owe: gold, funds, EPF, bank, FD. EMIs are added by the app itself.'), ('Chests', 'Things you save for, such as a trip.')]


def month(k): return datetime.date(int(k[:4]), int(k[5:7]), 1) if k else None
def day(d): return datetime.date.fromisoformat(d) if d else None


def rows_of(s):
    """The invented household as rows, tab by tab. s is None for the empty sheet."""
    if s is None: return {k: [] for k in ('Settings', 'EMIs', 'Cards', 'People', 'Limits', 'Month lines', 'Entries', 'Treasury', 'Chests')}
    v = s['settings']; note = lambda e: 'part payment' if e['part'] else 'on top of the month' if e['top'] else None
    return {
        'Settings': {**v['values'], 'gold': v['prices']['gold'], 'silver': v['prices']['silver']},
        'EMIs': [[e['name'], e['amt'], month(e['start']), month(e['end']), e['dueDay'], e['by'] or None, e['icon']] for e in v['emis']],
        'Cards': [[c['n'], c['dueDay']] for c in v['cards']],
        'People': [[a['name'], a['amt'], 'I send them' if a['dir'] == 'out' else 'They send me', a['note'], month(a['since'])] for a in v['allies']],
        'Limits': [[x['c'], x['a']] for x in v['limits']],
        'Month lines': [[month(k), l['n'], l['a'], TYPES[l['t']], ('no' if l.get('unpaid') else 'yes') if l['t'] == 'card' else None] for k in sorted(s['months']) for l in s['months'][k]],
        'Entries': [[day(e['d']), e['n'], e['a'], TYPES[e['t']], e['c'] or None, PAID.get(e['via']), note(e)] for e in s['entries']],
        'Treasury': [[OWNS[a['kind']], a['name'], a.get('grams'), a.get('purity'), a.get('paid') if a['kind'] != 'fd' else a['value'], a.get('extra'), a.get('value') if a['kind'] != 'fd' else None, a.get('rate'), day(a.get('on')), day(a.get('end')), 'yes' if a.get('epf') else None] for a in v['assets']],
        'Chests': [[c['name'], c['target'], c['saved'], month(c['by']), c['icon']] for c in v['chests']]}


# name, one line about it, [(title, width, look, list)]
TABS = [
    ('EMIs', 'One row for each EMI or loan. Use exactly the same name in "Month lines".', [('Name', 26, None, None), ('A month', 14, MONEY0, None), ('First month', 14, 'mmm yyyy', None), ('Last month', 14, 'mmm yyyy', None), ('Due day', 10, '0', None), ('Paid back by', 18, None, None), ('Icon', 8, None, None)]),
    ('Cards', 'One row for each credit card. Only a name, never a card number.', [('Name', 26, None, None), ('Due day', 10, '0', None)]),
    ('People', 'People who send you money every month, or whom you support.', [('Name', 22, None, None), ('A month', 14, MONEY0, None), ('Who pays', 18, None, ['They send me', 'I send them']), ('What for', 28, None, None), ('Since', 14, 'mmm yyyy', None)]),
    ('Limits', 'The most you want to spend on one kind of thing in a month.', [('Kind', 18, None, KINDS), ('A month', 14, MONEY0, None)]),
    ('Month lines', 'One row for each thing in a month. Amounts are always positive: the type says whether it comes in or goes out.', [('Month', 13, 'mmm yyyy', None), ('Name', 28, None, None), ('Amount', 14, MONEY0, None), ('Type', 20, None, list(TYPES.values())), ('Paid in full', 13, None, ['yes', 'no'])]),
    ('Entries', 'Single amounts with their day. An EMI, bill, card or income that is also in "Month lines" is the same money and counts once.', [('Day', 14, 'd mmm yyyy', None), ('Name', 28, None, None), ('Amount', 14, MONEY, None), ('Type', 20, None, list(TYPES.values())), ('Kind', 16, None, KINDS), ('Paid with', 12, None, list(PAID.values())), ('Note', 22, None, ['part payment', 'on top of the month'])]),
    ('Treasury', 'What you own, and money you owe to people. Do not add your EMIs here: the app knows them.', [('What', 20, None, list(OWNS.values())), ('Name', 24, None, None), ('Grams', 10, '0.###', None), ('Purity', 10, '0', ['24', '22', '18', '14', '999', '925', '900', '800']), ('Paid', 14, MONEY0, None), ('Making charges and GST', 24, MONEY0, None), ('Worth today', 14, MONEY0, None), ('Interest %', 12, '0.##', None), ('Since', 14, 'd mmm yyyy', None), ('Until', 14, 'd mmm yyyy', None), ('EPF grows by itself', 20, None, ['yes', 'no'])]),
    ('Chests', 'Things you save for.', [('Name', 24, None, None), ('Target', 14, MONEY0, None), ('Saved', 14, MONEY0, None), ('By month', 14, 'mmm yyyy', None), ('Icon', 8, None, None)])]


def dress(ws, about, titles):
    """Row 1 explains the tab, row 2 holds the titles."""
    ws.sheet_view.showGridLines = False
    ws['A1'] = about; ws['A1'].font = Font(name='Calibri', size=11, italic=True, color='3D6B57'); ws['A1'].alignment = Alignment(vertical='center'); ws.row_dimensions[1].height = 24; ws.row_dimensions[2].height = 22
    for i, (title, wide, look, _) in enumerate(titles, 1):
        c = ws.cell(2, i, title); c.font = Font(name='Calibri', size=11, bold=True, color=GOLD); c.fill = PatternFill('solid', fgColor=INK); c.alignment = Alignment(vertical='center', horizontal='right', indent=1) if look and 'm' not in look else Alignment(vertical='center'); ws.column_dimensions[get_column_letter(i)].width = wide
    ws.freeze_panes = 'A3'


def make(path, sample):
    data, wb, thin = rows_of(sample), Workbook(), Side(style='thin', color=LINE)
    ws = wb.active; ws.title = 'Start here'; ws.sheet_view.showGridLines = False; ws.column_dimensions['A'].width = 18; ws.column_dimensions['B'].width = 105
    put = lambda r, a, b=None, **f: [setattr(ws.cell(r, c, v), 'font', Font(name='Calibri', **{'size': 11, **f})) for c, v in ((1, a), (2, b)) if v is not None]
    put(1, 'My Finance Kingdom: ' + ('an example' if sample else 'your numbers'), size=18, bold=True, color=INK); ws.row_dimensions[1].height = 30
    if sample: put(2, 'Everything in this file is invented. It only shows how the sheet is filled in.', color='A03A2A', bold=True)
    steps = ['Fill in the tabs from left to right. A tab you do not need can stay empty.', 'Write months like Dec 2026 and days like 3 Dec 2026. Amounts are in rupees and always positive.', 'Excel or Numbers: save it as an Excel file (.xlsx), then choose "My Excel file" in the app.', 'Google Sheets: press Share, set General access to "Anyone with the link", copy the link, then choose "My Google Sheet" in the app and paste it.', 'The app asks for it at the first start. Later it is under Menu, Settings, Your numbers. If a row needs a look, the app names it and changes nothing.']
    for i, s in enumerate(steps): put(4 + i, f'Step {i + 1}', s); ws.cell(4 + i, 1).font = Font(name='Calibri', size=11, bold=True, color=INK)
    r = 11; put(r, 'Tab', 'What goes in', bold=True, color=GOLD)
    for c in (1, 2): ws.cell(r, c).fill = PatternFill('solid', fgColor=INK)
    for i, (a, b) in enumerate(START, 1): put(r + i, a, b); ws.cell(r + i, 1).font = Font(name='Calibri', size=11, bold=True, color=INK)
    r += len(START) + 2
    for i, (a, b) in enumerate([('Good to know', 'Paid with a credit card? Write it in "Entries" with "Card" under "Paid with". You see it, but it counts when you pay the card bill, so nothing counts twice.'), ('', 'EPF is an "Investment" with the name PF or EPF. Write your salary as it was before EPF was taken off.'), ('Keep it private', 'This file holds your own numbers. Never put it into a public place, such as a public GitHub repository.')]): put(r + i, a or None, b); ws.cell(r + i, 1).font = Font(name='Calibri', size=11, bold=True, color=INK)
    for row in ws.iter_rows(min_row=1, max_row=r + 3, max_col=2):
        row[1].alignment = Alignment(wrap_text=True, vertical='top'); row[0].alignment = Alignment(vertical='top')

    ws = wb.create_sheet('Settings'); titles = [('What', 28, None, None), ('Value', 14, MONEY0, None), ('What it means', 88, None, None)]; dress(ws, 'Type into the column "Value". What stays empty starts with a usual value.', titles)
    for i, (key, what, why) in enumerate(SETTINGS, 3):
        for c, v in ((1, what), (2, data['Settings'].get(key) if sample else None), (3, why)): x = ws.cell(i, c, v); x.border = Border(bottom=thin); x.font = Font(name='Calibri', size=11, color='3D6B57' if c == 3 else '000000')
        ws.cell(i, 2).number_format = MONEY0; ws.cell(i, 2).alignment = Alignment(horizontal='right', indent=1); ws.cell(i, 2).fill = PatternFill('solid', fgColor=PALE)

    for name, about, titles in TABS:
        ws = wb.create_sheet(name); dress(ws, about, titles); rows = data[name]; last = max(len(rows) + 60, 400 if name in ('Month lines', 'Entries') else 60) + 2
        for i in range(3, last + 1):
            row = rows[i - 3] if i - 3 < len(rows) else None
            for c, (_, _, look, _) in enumerate(titles, 1):
                x = ws.cell(i, c, row[c - 1] if row else None); x.font = Font(name='Calibri', size=11); x.border = Border(bottom=thin)
                if look: x.number_format = look
                if look: x.alignment = Alignment(horizontal='left') if 'm' in look else Alignment(horizontal='right', indent=1)
        for c, (title, _, _, words) in enumerate(titles, 1):
            if words:
                dv = DataValidation(type='list', formula1='"' + ','.join(words) + '"', allow_blank=True, showErrorMessage=title not in ('Kind', 'Purity'), errorTitle='My Finance Kingdom', error='Please choose one from the list.'); dv.add(f'{get_column_letter(c)}3:{get_column_letter(c)}{last}'); ws.add_data_validation(dv)
    for ws in wb: ws.page_setup.orientation = 'landscape'; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    wb.properties.creator = 'My Finance Kingdom'; wb.properties.title = 'My Finance Kingdom'; wb.save(path)


if __name__ == '__main__':
    out = HERE / 'public' / 'sheet'; out.mkdir(exist_ok=True)
    make(out / 'my-finance-sheet.xlsx', None); make(out / 'example.xlsx', json.loads((HERE / 'public' / 'sample.json').read_text('utf8')))
    print('public/sheet/my-finance-sheet.xlsx and example.xlsx written')
