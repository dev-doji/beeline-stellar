> Earlier plan, kept for history. It does not describe the app as it is now: see the [README](../../README.md).

# Goal

**By midday on 29 December 2026 (Lagos time), submit Beeline to Stellar Hacks: Full Orbit as a working testnet app that a judge can clone and run with one command.** The hard deadline is 21:00 the same day.

Beeline is a place to buy and sell tokenized assets on Stellar. Its core feature is the exit round: fund holders sell for stablecoins and everyone who sells that round gets the same price. Details: [PRD](PRD.md) and [spec](SPEC.md).

## Done means

Tick a box only when you have seen it work.

- [x] Sellers and buyers place orders with a discount limit, on testnet
- [x] All accepted sellers get the same price and the same sold share
- [x] Random tests find nobody trading outside their limit, and the contract never owing more than it holds
- [x] A stale, missing or jumping fund value, or USDC away from $1, stops the round
- [x] A stuck round can be refunded with the oracle switched off
- [x] An unapproved buyer is refused
- [x] Approved accounts buy and sell the fund and the stocks on Stellar's exchange, at the best price or their own
- [x] Markets, asset and portfolio screens work on testnet
- [ ] The web page takes a first-time user through a full round
- [x] One command runs the demo from a fresh clone and prints transaction links
- [x] The public README gives run steps and contract IDs, and names every stand-in and all earlier work
- [ ] Submitted on DoraHacks

## Milestones

| Date | Finished when |
|---|---|
| 25 Dec | Contract tests pass and settlement fits Stellar's limits |
| 26 Dec | Contracts are on testnet and the demo script runs |
| 27 Dec | The web page completes a round |
| 28 Dec | README done, and one outside person has tried it |
| 29 Dec | Fresh-clone run passes; submitted |

## Not doing

Borrowing, prediction markets, options, a stablecoin, AI agents, other chains, naira, real fund or stock tokens, price charts, mainnet, our own token, fees.

## If we fall behind

Cut in this order: the comparison view, extra wallets, the web order forms (keep the live round and receipt). Never cut tests, refunds or price checks.

## Judged on

Working product 30, innovation 25, market fit 25, code quality 20. What the judges can't confirm counts as not done.
