> Earlier plan, kept for history. It does not describe the app as it is now: see the [README](../../README.md).

# Beeline: technical spec

24 December 2026 · Implements the [PRD](PRD.md) · Target: Stellar testnet, Protocol 30

## Parts

```
             ┌── Stellar's exchange ── tokenized assets / USDC          (trade now)
 web app ────┤
 demo CLI ───┴── Exit contract ──┬── fund asset (Stellar Asset Contract, approval required)
                                 ├── USDC (Stellar Asset Contract)
                                 ├── fund value feed (SEP-40)
                                 └── USDC/USD feed (SEP-40, Reflector)
```

| Part | Built with | Ours? |
|---|---|---|
| Assets BTBILL, BEQ, tTSLA, tAAPL, tNVDA, NGTB, tDANGCEM, tMTNN, tGTCO | Stellar assets with approval required and revocable, each with its asset contract | Issued by us, stand-ins |
| Trading at once | Stellar's built-in exchange: path payments and offers, read through Horizon | No |
| `exit` contract | Soroban Rust SDK 30.0.0 | Yes |
| `test-gate` contract: admin of the three assets. `join` approves the caller and gives up to 10,000 units; `admit` (admin only) approves a contract | Soroban Rust SDK 30.0.0 | Yes, stand-in |
| `test-nav` contract: publishes values, fixed or growing at a set yearly rate | SEP-40 `lastprice` and `decimals` | Yes, stand-in |
| USDC/USD price | Reflector testnet, `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`, asset `Other("USDC")`, 14 decimals, updates every 300 s | No |
| Market maker | `scripts/market.mjs` posts three offers each side around each value | Yes, stand-in |
| Web app | Vite, React, JavaScript SDK 17.4.0, Varial | Yes |

One `exit` contract serves one fund. It has no upgrade function and no owner who can move funds. Only the fund has exit rounds; stocks trade on the exchange only.

## Trading at once

- **Best price** is a `pathPaymentStrictSend`: it trades against existing offers or not at all. The app quotes from the order book and refuses a result more than 0.5% worse.
- **My price** is a `manageBuyOffer` or `manageSellOffer`. Whatever does not match waits on the exchange until taken or cancelled.
- The exchange enforces approval: an account the issuer has not approved cannot receive the asset.

## Settings, fixed at deployment

| Setting | Demo | Intended real use |
|---|---:|---:|
| Round length | 300 s | 1 day |
| Wait before a stuck round can be cancelled | 300 s | 1 day |
| Oldest fund value accepted | 1 hour | 26 hours |
| Largest fund value change since the last settled round | 1% | set per fund |
| Oldest USDC price accepted | 15 min | 15 min |
| USDC distance from $1 | 1% | 1% |
| Smallest order | 1 USDC of value | set per fund |

These are our choices, not industry figures. A real fund value can legitimately move more than 1%, in which case rounds are cancelled and refunded until a new contract is deployed. That is a known limit of having no owner.

## Discount steps

Discounts go from 0 to 200 basis points in steps of 5, giving 41 steps. Orders are added into per-step totals as they arrive.

**This is the main design choice.** Settlement reads 41 totals per side, not a list of orders, so its cost does not grow with the number of users and nobody can block it by placing many orders.

## Data

| Key | Storage | Holds |
|---|---|---|
| `Config` | instance | Settings and contract addresses |
| `Current` | instance | Current round number |
| `LastNav` | instance | Fund value at the last settled round |
| `Round(n)` | persistent | Opening and closing time, status, the two arrays of 41 totals, result |
| `Order(n, address, side)` | persistent | Amount, step, collected or not |

One order per address, side and round. Adding to it keeps the first step; a different one is refused. Entries have their lifetime extended on every write. A round result stores: fund value, tokens sold, cash paid, accepted-seller total, seller cut-off step, last buyer step, and the cash used and tokens sold in that last step.

## Functions

| Function | Who | What |
|---|---|---|
| `sell(from, units, max_step)` | Holder | Locks fund tokens. Round must be open |
| `buy(from, cash, min_step)` | Approved buyer | Locks USDC. Round must be open |
| `cancel_sell(from)` | Holder | Returns tokens, only while open |
| `settle()` | Anyone | After closing: check prices, match, store the result, open the next round |
| `cancel_round()` | Anyone | After closing plus the waiting time, if still not settled: cancel the round, open the next |
| `collect(round, owner, side)` | Anyone, paid only to `owner` | Pays out once |
| `config()`, `current()`, `last_nav()`, `round(n)`, `order(…)`, `receipt(…)` | Anyone | Read only |
| `preview()` | Anyone | Read only. The result if the round settled now, and which price check would refuse it |

**Buyers cannot cancel.** Otherwise someone could show a large bid and pull it just before closing. The longest they are locked is one round plus the waiting time.

**Closing times** follow a fixed schedule. If settlement is late and less than half a round is left before the next closing time, that one is skipped. A closed round with no orders restarts with the next order, so a quiet market needs no one to settle it.

**Errors** are numbered from 1001, so they cannot be confused with errors passed through from a token.

**Status:** `Open` → `Settled` or `Void`. A round with no match is `Settled` with zero sold.

## Settlement

### 1. Price checks

Refuse, changing nothing, if any of these is true:

- the fund value is missing, zero, negative, too old or dated in the future;
- it moved more than the limit since the last settled round (the first round uses a starting value set at deployment);
- the USDC price is missing, too old, or more than 1% from $1.

The error names the check that failed. `settle` can be tried again until someone calls `cancel_round`.

### 2. Match

For fund value `V`, a buyer at step `t` pays `V × (1 − 5t / 10,000)` a token.

```
for each buyer step k that has cash:
    for each seller cut-off c, from strictest to most flexible:
        S = tokens from sellers whose limit is at least c
        fill buyers from step 0 up to k until S or the cash runs out
        if the average price respects the strictest seller still included:
            remember (tokens sold, cash paid); stop raising c
choose the result that sells most tokens; if equal, the one paying sellers more
```

- **Sellers** all receive the average price and the same sold share.
- **Buyers** pay exactly the discount they asked for. In the last step reached, they share what is left in proportion to their cash.

**Why buyers pay their own discount.** If one worst discount applied to everyone, a buyer could add a tiny order at 2% and drag the whole round down. Here, a $1 order at 2% beside $42,000 at 0.20% leaves the average discount at 0.20%.

**Known limits.**
- A strict seller can be left out of a round even though a partial use of the next buyer step might have included them. They get their tokens back.
- The rule sells the most tokens, which can mean a larger discount, though never beyond any accepted seller's limit.

### 3. Collect

Rounding always favours the contract, so it can never owe more than it holds.

| Who | Receives |
|---|---|
| Accepted seller | Cash: `units × cash paid ÷ S`, rounded down. Unsold tokens: `units − sold`, with `sold` rounded up |
| Seller not accepted | All tokens back |
| Buyer below the last step | Tokens for all their cash, rounded down |
| Buyer in the last step | Proportional tokens, rounded down. Unused cash back, rounded down |
| Buyer above the last step | All cash back |
| Anyone in a void round | Everything back |

Leftover dust stays in the contract. Amounts use `i128` with 7 decimals and checked arithmetic. Work out products before dividing.

## Approved holders

`buy` asks the fund's asset contract whether the buyer is `authorized`; no trustline counts as no. The exit contract itself must also be authorized, because it holds units during a round.

If a buyer loses approval before collecting, the transfer fails and their units stay claimable until approval returns. Other users are unaffected. An issuer could also freeze the exit contract's own balance. We document both and do not solve them now.

## Threats and answers

| Threat | Answer |
|---|---|
| Thin market price is manipulated | We never read a trading price for the fund |
| Fund value publisher lies or is hacked | Limited to a 1% change per round and by each user's limit. **Still a trusted party; say so** |
| First-come advantage, order splitting | Totals per step; no arrival order is stored |
| Fake bids | Cash is locked and buyers cannot cancel |
| Flood of orders | Fixed settlement cost, plus a smallest order size |
| Oracle stops | `cancel_round`, then full refunds |
| Collecting twice | Order marked collected before any transfer |
| Late seller sees the book | Possible: orders are public. Limits are respected, but privacy is not offered |
| Timing `settle` to pick a fund value | Anyone can call it, and the 1% limit applies. Small remaining risk |

## Tests

1. **Rules:** every function, status and error.
2. **Worked example:** the PRD table, to the last decimal.
3. **Price checks:** one test per refusal, and a retry that then works.
4. **Random rounds:** nobody outside their limit; payouts never exceed holdings; arrival order irrelevant; splitting changes only rounding.
5. **Cross-check:** the Rust result equals a small Python model on the same random rounds.
6. **Cost:** settlement with all 41 steps used on both sides fits the live network limits. Measured on the built contract: about 24.4 million instructions, against a limit of 400 million.

Two throwaway Python drafts were run on 24 December. One checked seller limits over 3,000 random rounds. The other checked collecting over about 140,000: payouts never exceeded holdings, arrival order changed nothing, and splitting an order into ten changed results by at most 10 of the smallest units. Neither tests the Rust contract. The reference model in `model/` replaced them.

## Web app

| Screen | Shows |
|---|---|
| Markets | Every asset: published value, best buy and sell, your holding |
| Asset, trade now | Offers on both sides, buy or sell at the best price or your own, your open offers |
| Asset, exit round (fund only) | Countdown, price checks, order form, estimate, receipts |
| Portfolio | Holdings and their value, open offers, exit orders |

The user signs with their own wallet through the Varial (formerly Freighter) extension, set to Testnet. **Get approved** adds the trustline and asks the approval desk. An "Add a test buyer" button places a real testnet exit order from a second key kept in the browser, so one person can try a round.

A banner on every screen says that this is testnet and that the assets and their values are made up.

## Repository

```
contracts/exit/   contracts/test-gate/   contracts/test-nav/
model/            reference model and cross-check
shared/           testnet code used by the app and the scripts
web/              landing page and app
scripts/          deploy, market maker, demo, tests
docs/             PRD.md, SPEC.md
```

The demo creates test accounts and its own contracts, runs three exit rounds, then trades on the exchange. Keys are generated locally and never committed. Circle's test USDC is bought with test XLM, so no manual faucet step is needed.

## Schedule

| Date | Finish |
|---|---|
| 24 Dec | PRD and spec agreed; tools installed |
| 25 Dec | `exit` contract, tests, cost check |
| 26 Dec | Stand-in contracts, testnet deployment, demo script |
| 27 Dec | Web app |
| 28 Dec | README, fixes, one outside tester |
| 29 Dec | Fresh-clone test; submit by midday |

**If we fall behind,** cut in this order: comparison view, wallet choice (support one), web order forms (keep the live round and receipt). Never cut tests, refunds or price checks.

## Checks before coding (done)

- [x] Stellar CLI 30.0.1 installed; the compile target is `wasm32v1-none`.
- [x] OpenZeppelin's token library does not work with SDK 30; not used.
- [x] Test USDC can be bought on the testnet exchange.

## Index fund (`contracts/index`)

One BIX stands for a fixed amount of each of the six stock tokens. `create` takes the tokens
in and mints shares; `redeem` burns shares and returns the tokens; `value` adds up the
amounts times their prices. There is no owner and the mix cannot be changed. Rounding
favours the fund. The share token's issuer is locked, so only the contract can create
shares. There is no rebalancing and no exit round for BIX yet.
