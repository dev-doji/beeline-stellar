# Beeline

Buy and sell tokenized assets with USDC on Stellar. Funds also get **exit rounds**: when many holders want out, every accepted seller gets the same price. Built for Stellar Hacks: Full Orbit.

**Try it: [usebeeline.xyz](https://usebeeline.xyz)** (the app is at [usebeeline.xyz/trade](https://usebeeline.xyz/trade)).

**Testnet only. Every asset and value is made up, and nothing here has been audited.**

## The problem

A tokenized fund can change hands at any hour, but what it owns can't always be sold at once. When many holders want out together, the first to ask can take all the cash. Selling into a thin market is no better: in February 2026 someone pushed a thinly traded fund token on Stellar from about $1 to over $100 and [drained about $10 million from a lending pool](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain).

## How it works

| | Trade now | Exit round |
|---|---|---|
| Assets | All: one fund and two stocks | The fund |
| Price | The best offers on Stellar's exchange, or your own | One price for all accepted sellers, near the published value |
| Runs on | Stellar's built-in exchange | Our contract |

The assets are ordinary Stellar assets that need the issuer's approval, as regulated tokens do. Stellar itself refuses to let an unapproved account hold them.

### An exit round

1. **Order.** Holders lock units and set the largest discount they accept. Buyers lock USDC and set the discount they want. Both run from 0% to 2% below the fund's published value.
2. **Settle.** When the round closes, anyone can settle it. The contract checks the prices, then uses the cheapest buyers first.
3. **Collect.** Every accepted seller gets the same price and sells the same share of their order. Buyers pay exactly the discount they asked for. Whatever didn't trade comes back.

Being first gives no advantage. If a price is missing, too old, or has moved too far, nothing trades. If that lasts, anyone can cancel the round and everyone is refunded. The contract has no owner who can move funds and can't be upgraded.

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
| Trading at once | An offer is placed and filled on Stellar's exchange. An unapproved account is refused |

### The web app

```
npm run dev
```

Open http://localhost:5173/trade/ and choose **Connect wallet**. You need the [Varial](https://www.freighter.app) extension (formerly Freighter), set to Testnet. Then choose **Get test money**.

- **Trade now:** open a market, choose **Get approved** if asked, then buy or sell.
- **Exit round:** open BTBILL, then **Exit round**. Sell, choose **Add a test buyer**, wait for the round to close (up to five minutes), then settle and collect.

The offers on the exchange come from a test market maker. To refill them on your own deployment, run `npm run market`.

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
npm run market
```

The new contract IDs go into `deployments/testnet.json`, which the app and the demo both read. Do this if testnet has been reset, because a reset deletes the contracts below.

## On testnet

| Contract | ID |
|---|---|
| Exit rounds | [`CAYSOLVAHZZ52UPYBPBLJJAXJSKRIHMMMEVBNLFTLLSEN4BJBGQOFIBX`](https://stellar.expert/explorer/testnet/contract/CAYSOLVAHZZ52UPYBPBLJJAXJSKRIHMMMEVBNLFTLLSEN4BJBGQOFIBX) |
| Approval desk (stand-in) | [`CAC5OK4HT3SWBHLGI35RPGMBJE7V4ZLWXPTWFNDM26N474R3ZYJR6VXQ`](https://stellar.expert/explorer/testnet/contract/CAC5OK4HT3SWBHLGI35RPGMBJE7V4ZLWXPTWFNDM26N474R3ZYJR6VXQ) |
| Value feed (stand-in) | [`CAEK7CAQ2UKCACBVJPNNW2CLEVD7NZKTM7CLMF2PQ6QJ5XUHMHUWS7PJ`](https://stellar.expert/explorer/testnet/contract/CAEK7CAQ2UKCACBVJPNNW2CLEVD7NZKTM7CLMF2PQ6QJ5XUHMHUWS7PJ) |
| BTBILL (fund, stand-in) | [`CBHEY4L2WEQFW257FMJIMDYIFIJDP42SKY3YKVJ3XLDMIICF3Q3A7OAJ`](https://stellar.expert/explorer/testnet/contract/CBHEY4L2WEQFW257FMJIMDYIFIJDP42SKY3YKVJ3XLDMIICF3Q3A7OAJ) |
| Index fund (BIX) | [`CB52YJ6N33C2SEIWWERVOWZYSVVPFGHZAPYJI6FS2H5IV53ULSL5364Z`](https://stellar.expert/explorer/testnet/contract/CB52YJ6N33C2SEIWWERVOWZYSVVPFGHZAPYJI6FS2H5IV53ULSL5364Z) |
| BEQ (stand-in) | [`CDXJVJITNOXTPAW46XFSG453FUQXH42B6X2TJQYOOZV7D62Q54MCWVQX`](https://stellar.expert/explorer/testnet/contract/CDXJVJITNOXTPAW46XFSG453FUQXH42B6X2TJQYOOZV7D62Q54MCWVQX) |
| tTSLA (stand-in) | [`CD5FXFRRVIQGLNVH7AO4FPSOLV64GZRAFUEVVXRV3DV27QN3YMMJEOQM`](https://stellar.expert/explorer/testnet/contract/CD5FXFRRVIQGLNVH7AO4FPSOLV64GZRAFUEVVXRV3DV27QN3YMMJEOQM) |
| tAAPL (stand-in) | [`CDAFLR3AHYZRZSML75WTFXR5ZYLPSRDR5XEMGK3ROE23SC2QBSYQYOFH`](https://stellar.expert/explorer/testnet/contract/CDAFLR3AHYZRZSML75WTFXR5ZYLPSRDR5XEMGK3ROE23SC2QBSYQYOFH) |
| tNVDA (stand-in) | [`CCRSOODAWTTAXNMEPVKOWQHM25PIEQXURIH54M4PLABFQEHUEMCKFDQP`](https://stellar.expert/explorer/testnet/contract/CCRSOODAWTTAXNMEPVKOWQHM25PIEQXURIH54M4PLABFQEHUEMCKFDQP) |
| NGTB (stand-in) | [`CB2YSY2ASKQBZDR4YSGNXLI75ZAG5HBUFM2ADU3WHBGIPWWSS5G7JO4Q`](https://stellar.expert/explorer/testnet/contract/CB2YSY2ASKQBZDR4YSGNXLI75ZAG5HBUFM2ADU3WHBGIPWWSS5G7JO4Q) |
| tDANGCEM (stand-in) | [`CBNDA7LEPNZRFKVVG2E7OHI2PFPTRF3XICPEBY2WRWBC5DK4CZK5R5O2`](https://stellar.expert/explorer/testnet/contract/CBNDA7LEPNZRFKVVG2E7OHI2PFPTRF3XICPEBY2WRWBC5DK4CZK5R5O2) |
| tMTNN (stand-in) | [`CDNBJOUDF7MJN2THJPE7BFH5HRUSL7TEUFYN7VROW4WYHTPAAMP35IKG`](https://stellar.expert/explorer/testnet/contract/CDNBJOUDF7MJN2THJPE7BFH5HRUSL7TEUFYN7VROW4WYHTPAAMP35IKG) |
| tGTCO (stand-in) | [`CCID2MEI6223SKC4MBCZUPXPHJGPNKN6H4F6PQTO2E5H5I5FDX7JUEME`](https://stellar.expert/explorer/testnet/contract/CCID2MEI6223SKC4MBCZUPXPHJGPNKN6H4F6PQTO2E5H5I5FDX7JUEME) |
| BIX (stand-in) | [`CD3XWXK73IMN2SQFGAQBIWA4QKU5URFU76CUW33LPQC55NCHGXSETQBG`](https://stellar.expert/explorer/testnet/contract/CD3XWXK73IMN2SQFGAQBIWA4QKU5URFU76CUW33LPQC55NCHGXSETQBG) |

Issuer of the listed assets, BIX aside: `GBSPS4NGXF7RR3ERXSMJPQVQ2XFEIP7QLSX2CGOXVDFMSNOBMQIULQ3O`.

The demo creates fresh contracts from the same code each time, so its IDs differ.

## What is real and what is a stand-in

| Part | Status |
|---|---|
| Trades on the exchange, exit rounds, approval rules | Real, on Stellar testnet |
| USDC price check | Real: [Reflector](https://reflector.network)'s testnet oracle |
| USDC | Circle's test token, bought with test XLM. No value |
| BTBILL, BEQ, tTSLA, tAAPL, tNVDA, NGTB, tDANGCEM, tMTNN, tGTCO, BIX | **Stand-ins.** Test tokens issued by us that hold nothing |
| Approval | **Stand-in.** A contract that approves anyone who asks and gives free units |
| Values | **Stand-ins.** We publish them. The fund starts at $1.05 and grows 4.5% a year; the stocks stay put |
| Offers | **Stand-in.** A script of ours posts them |
| Test buyer | A second testnet key kept in your browser, so one person can try a round |

## Design choices

- **Settling costs the same however many people order.** Orders are added into 41 discount steps as they arrive, so settlement never loops over users. The worst case we measured uses about 24 million instructions, against a limit of 400 million.
- **Buyers pay their own discount.** If the largest discount applied to everyone, one tiny order at 2% could drag down the price for all sellers.
- **Buyers can't cancel.** Otherwise someone could show a large bid and withdraw it just before closing.
- **Rounding always favours the contract**, so it can pay everyone.

## Known limits

- As with any regulated asset, the issuer can withdraw an account's approval. That includes the exit contract's own balance.
- Offers are only as deep as whoever posts them. Today that is our script.
- The publisher of the fund value is trusted. The 1% limit on change per round and each user's own discount limit reduce the damage from a bad value, but don't remove it.
- If the fund's value really moves more than 1% between settled rounds, rounds are refunded until a new contract is deployed. That is the price of having no owner.
- Orders are public while a round is open.
- A buyer who loses approval before collecting can't receive tokens until they are approved again.
- We haven't yet confirmed demand with a fund issuer or market maker.

## Where things are

| Folder | Contents |
|---|---|
| `contracts/exit` | The market contract |
| `contracts/test-gate`, `contracts/test-nav` | The stand-in approval desk and value feed |
| `model` | The Python model used to check the contract |
| `shared`, `scripts`, `web` | Testnet code, the demo and the web app |
| `docs` | [Product requirements](docs/PRD.md) and [technical spec](docs/SPEC.md) |

## Earlier work

The idea comes from earlier Stacka research, which included a Python model and a Solidity prototype of a batch market. Everything in this repository was written for this hackathon in December 2026, including the Rust contract and its Python model. Claude, an AI assistant, helped write it.

The Beeline name, logo, web address and visual style come from the author's earlier [Beeline project for Solana](https://github.com/dev-doji/beeline-relay), which previews a sale and alerts on price. This is a separate project for Stellar: its code, including the web pages, was not copied from that one.

## Licence

[MIT](LICENSE)
