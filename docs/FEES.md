# What Beeline charges and earns

These are the settings of the test-network lending contract (`contracts/lend`). Nothing here has
earned real money. The yearly figures are worked examples, not forecasts.

## Fees

| What | Amount | Paid by | Goes to | Built |
|---|---|---|---|---|
| Borrowing fee | 0.5% of each loan, once | Borrower | Beeline | Yes |
| Interest | 3% a year when the pool is idle, 10% at 80% lent, 60% at 100% | Borrower | 85% lenders, 15% Beeline | Yes |
| Term interest | 1% a year for 15 days, 3% for 30, 6% for 90, on top, charged when borrowing | Borrower | 85% lenders, 15% Beeline | Yes |
| Closing a bad loan | 2% of the debt, out of the closer's 8% margin | Closer (from the borrower's collateral) | Beeline | Yes |
| Trading | 0.25% suggested | Buyer or seller | Beeline | **No** |

Beeline's share stays in the pool as reserves and takes losses before lenders do.

## Loan limits

Borrow up to 50% of the collateral's value. The loan can be closed once the debt passes 65%.
A loan at 35% is closed only after the price falls 46%.

## What a borrower pays

$100 for six months, with 70% of the pool lent out (9.1% a year): $0.50 fee + about $4.59
interest = **about $5.09**.

## What it could earn in a year

Assumes 70% of the pool is always lent, loans last six months on average and 5% of loans are closed.

| Money lent to the pool | Lenders earn (5.4%) | Beeline: interest share | Borrowing fees | Closing fees | Beeline total |
|---|---|---|---|---|---|
| $100,000 | $5,429 | $958 | $700 | $70 | **$1,728** |
| $1,000,000 | $54,294 | $9,581 | $7,000 | $700 | **$17,281** |
| $10,000,000 | $542,938 | $95,813 | $70,000 | $7,000 | **$172,813** |

Costs are not taken off: audit, licences, price feeds, finding users.

For comparison, a 0.25% trading fee on $1,000,000 of trades a month would be $30,000 a year.
Trading is likely the larger income at the start.

## Where lenders' money comes from, and what can go wrong

Only from borrowers' interest. An empty pool of borrowers means almost nothing earned. Lenders can
lose money if a price falls faster than loans are closed, and can only take out what is not lent.
Fund prices can fall.

## Before real money

An independent audit of the contract, a price feed that does not depend on one person, legal advice
and licences for lending and securities in each country served, and approval from each asset's issuer.
