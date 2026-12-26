# MoMo Spending Tracker

A web app for digging into MTN Mobile Money statements. Drop in your statement PDFs and get a detailed breakdown of where your money comes from, where it goes, and what it costs you.

**Your data never leaves your computer.** Statements are read and analysed in the browser and stored in its local storage. There is no server.

## Running it

```bash
npm install
npm run dev        # opens on http://localhost:5173
```

Other scripts: `npm test` (unit tests), `npm run build` (production build in `dist/`), `npm run preview` (serve the build).

## What it shows

| Tab | What's in it |
| --- | --- |
| **Overview** | Money in/out, net, per-day and per-month spending, typical payment, fees, monthly chart, category split, headline insights |
| **Year wrap** | A yearly review: totals, average spending and income per month, the highest and lightest spending months, best and worst months for saving, quarter and half-year comparison, top categories, top people paid and paying you, biggest payment/income/day, habits (favourite weekday and hour), no-spend streaks, and what loans, fees and unlisted charges cost over the year. Compares with the previous year when there's data for it |
| **Insights** | Plain-language findings, regular payments and income (with the next expected date), money that passes straight through you, unusually large payments, heaviest spending days |
| **Categories** | Spending and income by category (total, share, per month, typical, largest), the monthly mix, and which categories are rising or falling |
| **People** | Everyone you send to or receive from: totals both ways, net, how often you pay them. **Tag** a person to give them a real category (Food, Rent, Family…) |
| **Loans & fees** | Every QwikLoan: cost, days to repay, rollovers (repaying one loan to take the next), annualised rate, growth in loan size. Fees by category and payment size. **Charges the statement doesn't list**, found where one transaction's opening balance doesn't match the previous closing balance |
| **Patterns** | Weekday × hour heatmap, spending by weekday, hour and day of the month, small payments under GHS 5 |
| **Balance** | Daily balance chart, days below your low-balance mark, month-by-month table including loans and own-account moves |
| **Transactions** | Search, filter, sort and export to CSV |
| **Rules** | Your re-categorisation rules and settings |

The date range, month picker and **Count loans** / **Count own-account moves** switches at the top apply to every tab. By default, loans aren't counted as income, loan repayments aren't counted as spending, and moves to your own other wallet or bank account aren't counted either way.

## Importing

- **PDF**: MTN MoMo "Mobile Money Transaction History" statements. If the PDF has a password, enter it before dropping the file. The importer finds the table header, matches each value to the nearest column, and joins names that wrap over several lines. Transactions are categorised from the statement's own fields (type, recipient, reference and the OVA provider code), so airtime, data sellers, electricity, betting, Telecel/bank transfers, QwikLoan disbursements and repayments, GCB moves and MoMo interest are recognised automatically. Zero-value overdraft log lines are dropped. If the importer can't find the header, it shows the raw text it read so the parser can be adjusted (`src/lib/statement.ts`).
- **CSV**: this app's own export, or the CSV from the earlier MoMo dashboard (`date,time,direction,group,category,party,amount,fee,balance_before,balance_after`).

Importing the same or overlapping statements twice won't create duplicates.

## Layout

```
src/
  lib/analysis.ts     all calculations (pure functions, unit-tested)
  lib/statement.ts    statement table reconstruction and MoMo categorisation (pure, testable)
  lib/pdf.ts          PDF text extraction in the browser
  lib/categorize.ts   first-pass categories and user rules
  lib/csv.ts          CSV import/export
  lib/store.ts        local storage
  views/              one file per tab
```

`npm test` also runs `statements.local.test.ts` when there are PDFs in `statements/`: it parses them, checks every row's balance change against its amount and fee, and writes a summary to `data/report.txt`. It's skipped elsewhere.

Statement PDFs and exports are git-ignored (`statements/`, `*.pdf`, `data/`). Keep personal files there.
