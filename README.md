# Beeline

A daily market where holders of a tokenized fund sell for USDC, and everyone who sells in a round gets the same price. Built on Stellar for Stellar Hacks: Full Orbit.

**Try it: [usebeeline.xyz](https://usebeeline.xyz)** (the app is at [usebeeline.xyz/trade](https://usebeeline.xyz/trade)).

**Testnet only. The fund token and its published value are stand-ins, and nothing here has been audited.**

## The problem

A tokenized fund can change hands at any hour, but what it owns can't always be sold at once. When many holders want out together, the first to ask can take all the cash. Selling into a thin market is no better: in February 2026 someone pushed a thinly traded fund token on Stellar from about $1 to over $100 and [drained about $10 million from a lending pool](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain).

## How it works

1. **Order.** Holders lock tokens and set the largest discount they accept. Buyers lock USDC and set the discount they want. Both run from 0% to 2% below the fund's published value.
2. **Settle.** When the round closes, anyone can settle it. The contract checks the prices, then uses the cheapest buyers first.
3. **Collect.** Every accepted seller gets the same price and sells the same share of their order. Buyers pay exactly the discount they asked for. Whatever didn't trade comes back.

Being first gives no advantage. If a price is missing, too old, or has moved too far, nothing trades. If that lasts, anyone can cancel the round and everyone is refunded. The contract has no owner and can't be upgraded.

## How to run

You need [Node.js](https://nodejs.org) 22.12 or later. No wallet, keys or faucet visits.

```
npm install
npm run demo
```

The demo takes about six minutes, because it waits for real rounds to close on testnet. It creates its own accounts and contracts, then prints a transaction link for every step:

| Round | What it shows |
|---|---|
| 1. A normal day | An unapproved buyer is refused. Two sellers get the same price. Collecting twice is refused |
| 2. Not enough cash | Both sellers sell the same share, although one ordered first |
| 3. An old fund value | Settlement is refused, the round is cancelled, and everyone gets their money back |

### The web app

```
npm run dev
```

Open http://localhost:5173/trade/ and choose **Use a practice wallet**. It makes a testnet key in your browser and funds it. Place a sell order, choose **Add a practice buyer**, wait for the round to close (up to five minutes), then settle and collect. The Varial extension also works if it is set to Testnet.

### Tests

```
npm test
```

This also needs [Rust](https://rustup.rs) and Python 3. The first run compiles everything and takes a few minutes.

| Test | Checks |
|---|---|
| Contract rules | Every function and every refusal, including each price check |
| Random rounds | Nobody trades outside their limit, and the contract never owes more than it holds |
| Cross-check | Rust, JavaScript and a separate Python model agree exactly on 1,500 rounds |

To rebuild and deploy your own copy, install [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.0.1, then:

```
rustup target add wasm32v1-none
npm run build:contracts
npm run deploy
```

The new contract IDs go into `deployments/testnet.json`, which the app and the demo both read. Do this if testnet has been reset, because a reset deletes the contracts below.

## On testnet

| Contract | ID |
|---|---|
| Market | [`CBFTNBH66P2OTIW2GKO5UJJ323ZY7TCNPEAX7NLFZ5QD74PEY62IXEW5`](https://stellar.expert/explorer/testnet/contract/CBFTNBH66P2OTIW2GKO5UJJ323ZY7TCNPEAX7NLFZ5QD74PEY62IXEW5) |
| Fund token (stand-in) | [`CBCPOMWDCFLAW7LNDNR4RTL7ZSJA7BIJIK7IXOAM43HHXH7LQWDKGAS5`](https://stellar.expert/explorer/testnet/contract/CBCPOMWDCFLAW7LNDNR4RTL7ZSJA7BIJIK7IXOAM43HHXH7LQWDKGAS5) |
| Fund value feed (stand-in) | [`CCV4MWFCWZETKXVVSBI6PMEZBV74UI3T2UQL7JFTF2GU6O2NPTOFCDKF`](https://stellar.expert/explorer/testnet/contract/CCV4MWFCWZETKXVVSBI6PMEZBV74UI3T2UQL7JFTF2GU6O2NPTOFCDKF) |

The demo creates fresh contracts from the same code each time, so its IDs differ.

## What is real and what is a stand-in

| Part | Status |
|---|---|
| Contract, matching, transactions | Real, on Stellar testnet |
| USDC price check | Real: [Reflector](https://reflector.network)'s testnet oracle |
| USDC | Circle's test token, bought with test XLM. No value |
| Fund token | **Stand-in.** Our own token with a list of approved holders. Anyone can approve themselves, to make testing easy |
| Fund value | **Stand-in.** We publish it. It starts at $1.05 and grows 4.5% a year |
| Practice wallet | A testnet key kept in your browser's storage. Never send it anything of value |

## Design choices

- **Settling costs the same however many people order.** Orders are added into 41 discount steps as they arrive, so settlement never loops over users. The worst case we measured uses about 24 million instructions, against a limit of 400 million.
- **Buyers pay their own discount.** If the largest discount applied to everyone, one tiny order at 2% could drag down the price for all sellers.
- **Buyers can't cancel.** Otherwise someone could show a large bid and withdraw it just before closing.
- **Rounding always favours the contract**, so it can pay everyone.

## Known limits

- The publisher of the fund value is trusted. The 1% limit on change per round and each user's own discount limit reduce the damage from a bad value, but don't remove it.
- If the fund's value really moves more than 1% between settled rounds, rounds are refunded until a new contract is deployed. That is the price of having no owner.
- Orders are public while a round is open.
- A buyer who loses approval before collecting can't receive tokens until they are approved again.
- We haven't yet confirmed demand with a fund issuer or market maker.

## Where things are

| Folder | Contents |
|---|---|
| `contracts/exit` | The market contract |
| `contracts/test-fund`, `contracts/test-nav` | The stand-in token and value feed |
| `model` | The Python model used to check the contract |
| `shared`, `scripts`, `web` | Testnet code, the demo and the web app |
| `docs` | [Product requirements](docs/PRD.md) and [technical spec](docs/SPEC.md) |

## Earlier work

The idea comes from earlier Stacka research, which included a Python model and a Solidity prototype of a batch market. Everything in this repository was written for this hackathon in December 2026, including the Rust contract and its Python model. Claude, an AI assistant, helped write it.

The Beeline name, logo, web address and visual style come from the author's earlier [Beeline project for Solana](https://github.com/dev-doji/beeline-relay), which previews a sale and alerts on price. This is a separate project for Stellar: its code, including the web pages, was not copied from that one.

## Licence

[MIT](LICENSE)
