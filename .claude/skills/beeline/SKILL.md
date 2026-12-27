---
name: beeline
description: Rules for building, testing and reviewing Beeline, a Stellar testnet app to buy, borrow against, lend and sell tokenized funds. Use for any change to its contracts, model, demo script, web app or README.
---

# Working on Beeline

Read `README.md` before changing behaviour. The README and landing page must say exactly what the app does: change them in the same commit as the behaviour. Old plans are in `docs/earlier/`.

## Layout

| Path | Holds |
|---|---|
| `contracts/exit/` | The exit round contract (Rust, Soroban) |
| `contracts/lend/` | The lending pool |
| `contracts/test-gate/`, `contracts/test-nav/` | Stand-in approval desk and value feed |
| `scripts/market.mjs` | Stand-in market maker on Stellar's exchange |
| `model/` | Python reference model, cross-checked against the contract |
| `web/` | Web app |
| `scripts/demo.mjs` | One-command demo |

## Rules that must always hold

1. All accepted sellers in a round get the same price and the same sold share.
2. Nobody trades outside the discount limit they set.
3. Order of arrival changes nothing.
4. Rounding favours the contract. It never owes more than it holds.
5. A failed price check changes nothing. A stuck round can always be refunded without an oracle.
6. Settlement cost does not grow with the number of users.
7. No upgrade function, and no owner who can move funds.
8. Never price the fund from a trading price.

A change that breaks one of these is wrong, even if the tests pass.

## Before calling a change finished

- Run the contract tests (`cargo test`) and the model cross-check.
- Add a test for each new refusal or error.
- For settlement changes, re-check the cost against Stellar's live limits.
- Say what you ran and what you did not.

## Safety

- Testnet only. No mainnet transactions.
- Never commit or print secret keys. Keep generated keys in an ignored folder.
- Versions: Protocol 30, Soroban Rust SDK 30.0.0, Stellar CLI 30.0.1, JavaScript SDK 17.4.0. Check current Stellar docs rather than relying on memory.

## Hackathon rules

- Only work done 14–29 December 2026 is scored. Declare the earlier Stacka research, Python model and Solidity prototype in the README, and don't copy their code in as new.
- Keep this repository separate from the Elysium work.
- Claim only what a judge can check. Label every stand-in.

## Writing

Plain English in the app and docs. Say "stand-in", not "mock oracle integration".
