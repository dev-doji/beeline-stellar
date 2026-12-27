> Earlier plan, kept for history. It does not describe the app as it is now: see the [README](../../README.md).

# Beeline: product requirements

24 December 2026 · For Stellar Hacks: Full Orbit · Submit by 29 December, 21:00 Lagos time · [Technical spec](SPEC.md)

## In one line

A place on Stellar to buy and sell tokenized assets, where fund holders can also leave through a daily round that gives every seller the same price.

**Scope added on 24 December:** trading at any time on Stellar's built-in exchange for one made-up fund and two made-up stocks, with markets, asset and portfolio screens. The exit round below is the core feature inside it. The sections that follow describe the exit round.

## What we are building

**A standalone app with its own smart contract on Stellar.** It is not a plugin for Blend, Templar, Curve or AXIS, and it works if none of them are available.

It connects to three things that already exist on Stellar:

| Connects to | Why |
|---|---|
| Any fund token that follows Stellar's token standard (SEP-41) | A fund can use us without changing its token |
| Test USDC | What buyers pay with |
| Price oracles that follow the common standard (SEP-40) | Fund value, and a check that USDC is still worth about $1 |

## Which hackathon ideas this answers

- **"Put tokenized assets to work"**: this is the main one. We take the "clean way to exit" half.
- **"A market Stellar doesn't have yet … with proper oracle guards"**: we borrow the second half. The market is a new type, and it refuses to trade on bad prices. We are not building a prediction market, options or a stablecoin.

### Why exit and not borrowing

- Borrowing is already served. [Templar Precept](https://www.templarfi.org/blog/precept) went live on 9 November with a market that lends USDC against deJAAA, a tokenized fund. It has been audited.
- Lending needs interest, liquidations and bad-debt handling. That is too much to do safely in five days.
- The two fit together. A lender that seizes fund tokens needs somewhere to sell them.

### Why not build on the four named protocols

| Protocol | What it does | Our decision |
|---|---|---|
| Blend | Lending pools | Later: lenders sell seized fund tokens through us |
| Templar Precept | Isolated lending markets | Later: same |
| Curve | Swaps between assets of nearly equal price; [StableSwap live since 29 October](https://news.curve.finance/curve-is-live-on-stellar/) | Not used. It needs money sitting in a pool all day |
| AXIS | [Live order book](https://axis.markets/docs/developers/overview/), with a testnet version | Later: show its price beside ours |

## The problem

A tokenized fund can move at any hour, but the assets behind it cannot always be sold at once. When many holders want out together:

- the first to ask may take the available cash, which rewards running;
- a thin open market can give a very bad price, or be manipulated.

The second has happened on Stellar. On 22 February 2026 an attacker pushed the thinly traded USTRY token from about $1 to over $100 and [drained roughly $10 million from a lending pool](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain). So we price from the fund's own published value, never from the last trade.

**Size of the opportunity.** Tokenized funds on Stellar were reported at [about $4.9 billion](https://cryptobriefing.com/tokenized-fund-market-cap-stellar-surges-4-9-billion/). Reports from mid-2026 put [little of that in DeFi](https://crypto.news/stellars-3b-rwa-market-faces-a-2m-defi-gap/).

**What we don't know.** We have no evidence yet that a fund or buyer wants this. See "Before we submit".

## Who it is for

| User | Wants | Gets |
|---|---|---|
| **Holder** | Cash today without being punished for asking second | The same price and the same share as every other accepted seller |
| **Buyer** (market maker, treasury) | Fund tokens at a small discount | Exactly the discount they asked for, never less |
| **Fund manager** | Fewer rushed redemptions | An exit that uses buyers' money, not the fund's cash |

First customer to pursue: a fund issuer already on Stellar. Holders arrive through the fund.

## How a round works

1. **Open.** Holders lock tokens and set the largest discount they accept. Buyers lock USDC and set the discount they want. Discounts run from 0% to 2%.
2. **Close.** No new orders. Rounds are daily in real use and five minutes in the demo.
3. **Settle.** Anyone can press the button. The contract checks the prices, then matches the cheapest buyers first.
4. **Collect.** Sellers collect USDC and any unsold tokens. Buyers collect tokens and any unspent USDC. Each gets a receipt.

If a price check fails, nothing trades. If it is still failing after a set waiting time, the round is cancelled and everyone takes back what they put in.

### Worked example

Fund value: $1.05 a token. Ada sells 60,000 and accepts up to 1.00% off. Bola sells 40,000 and accepts up to 0.50%.

| | Two buyers: $42,000 at 0.20% and $31,500 at 0.60% | Only the first buyer |
|---|---:|---:|
| Tokens sold | 70,261 | 40,080 |
| Share of each order sold | 70.26% | 40.08% |
| Average discount, same for Ada and Bola | 0.37% | 0.20% |
| Ada receives | $44,100 | $25,200 |
| Bola receives | $29,400 | $16,800 |

If Ada splits her order into ten, the result is the same apart from rounding in the last decimal.

## Requirements

### Must have

| # | Requirement | Done when |
|---|---|---|
| R1 | Sellers and buyers place orders with a discount limit | Funds are locked in the contract, shown by a testnet transaction |
| R2 | Same price and same share for all accepted sellers | Tests show arrival order changes nothing, and splitting changes only rounding |
| R3 | Nobody trades outside their limit | Random tests find no violation |
| R4 | Refuse stale, missing or jumping fund values, and USDC away from $1 | One test per case, plus one live refusal in the demo |
| R5 | A stuck round can always be refunded | Test passes with the oracle switched off |
| R6 | The contract never owes more than it holds | Checked after every step in random tests |
| R7 | Only approved holders can buy the fund token | An unapproved buyer is refused when ordering |
| R8 | Web page to sell, buy, settle and collect, with a receipt | A first-time user finishes a round unaided |
| R9 | One command runs a full demo on testnet | Works from a fresh clone and prints transaction links |

### Nice to have, only if R1 to R9 are finished

- Compare a crowded day under "first come, first served" with ours, side by side.
- Automatically carry unsold tokens into the next round.

### Not in this version

Borrowing, prediction markets, options, a stablecoin, AI agents, other chains, naira, real fund tokens, mainnet, our own token, fees.

## What is real and what is a stand-in

| Part | In the demo |
|---|---|
| Contract, matching, transactions | Real, on Stellar testnet |
| USDC price check | Real: Reflector's testnet oracle, checked working on 24 December |
| USDC | Circle's test token, no value |
| Fund token | **Stand-in.** Our own test token with an approved-holder list |
| Fund value | **Stand-in.** We publish it. On mainnet, RedStone lists feeds for [funds including BENJI and USTRY](https://developers.stellar.org/docs/data/oracles/oracle-providers) |

The README and the app must both say this.

## How it scores

| Judging | Points | Our answer |
|---|---:|---|
| Working product | 30 | R9: one command, real transactions |
| Innovation | 25 | We found no daily same-price exit on Stellar in a brief search. Other entries are hidden, so we can't rule out overlap |
| Market fit | 25 | Named users and a real incident. Weakest point: no customer conversation yet |
| Code quality | 20 | Small contract, random tests, honest README |

## Competition

| Product | Difference |
|---|---|
| [Upshift vaults](https://docs.upshift.finance/vault-architecture/stellar) | Pays instantly up to the vault's cash, then holders wait |
| [Fission](https://cryptobriefing.com/fission-instant-usdc-liquidity-sisf-solana/) | One buyer sets the price, and it is on Solana |
| AXIS, Curve | Trade continuously, so size and timing change your price |
| The fund's own redemption | Full value, on the fund's timetable. We are the option when that is too slow |

## Rules we must respect

- **Only work from 14 to 29 December is scored.** The contract is new Rust code in a new repository. The README declares the earlier Stacka research, Python model and Solidity prototype.
- **Elysium.** Keep that code separate and declare this project there as earlier work.
- Test tokens only. Selling fund tokens to the public is regulated in most places, so real use needs legal advice first.

## Before we submit

- [ ] Register on DoraHacks (you).
- [ ] Speak to one fund issuer or market maker (you). Ask: "How do your holders get out today, and what does it cost them?" Report what they say, even if it is a no.
- [ ] Fresh-clone test on a clean folder.
- [ ] Submit by midday on 29 December.
