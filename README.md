# Beeline

**A trading desk for tokenized stock funds on Stellar.** Holders buy and sell with USDC at any hour. When many want out at once, an **exit round** gives every accepted seller the same price. Built for Stellar Hacks: Full Orbit.

**Try it: [usebeeline.xyz](https://usebeeline.xyz)** (the app is at [usebeeline.xyz/trade](https://usebeeline.xyz/trade)).

**Testnet only. The tokens are test copies, and nothing here has been audited.**

## The problem

WisdomTree's stock fund tokens (SPXU, TECH, EQTY, LNGV) are on Stellar mainnet, held by wallets the issuer has approved. When we checked on 25 December 2026, none of the four had a single offer against USDC on Stellar's exchange. The app and the landing page read the current numbers from mainnet, so you can check.

A holder who wants to sell there has nobody offering a price. And when many want out together, whoever asks first can take what cash there is.

Beeline has no tie to WisdomTree and cannot trade its tokens: only the issuer can approve who holds them. What we show is the desk such an issuer could switch on, running with test copies. We have not yet confirmed with an issuer or a holder that they want it.

## The solution

| | Trade now | Exit round |
|---|---|---|
| Funds | All four | tSPXU |
| Price | The best offers on Stellar's exchange, or your own | One price for all accepted sellers, near the fund's price |
| Runs on | Stellar's built-in exchange | Our contract |

The tokens are ordinary Stellar assets that need the issuer's approval, like the real ones. Stellar itself refuses to let an unapproved account hold them.

### An exit round

1. **Order.** Holders lock units and set the largest discount they accept. Buyers lock USDC and set the discount they want. Both run from 0% to 2% below the fund's published price.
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

Open http://localhost:5173/trade/ and choose **Start free**. There is nothing to install: it opens a real Stellar testnet account with test money in it. To use your own wallet, choose **I have a Stellar wallet**, which needs the [Varial](https://www.freighter.app) extension (formerly Freighter) set to Testnet.

- **Trade now:** choose a fund, enter an amount, check the summary and confirm. The first purchase of a fund also gets the account approved to hold it.
- **Selling more than buyers can take:** just sell. The app puts it into the fund's exit round, shows the time left and finishes it, with nothing else to do. To see this, sell **All** of the US 500 units a new account starts with. A test buyer joins by itself. Only US 500 has rounds; for the other funds the unsold part waits as an offer.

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
| Exit rounds (tSPXU) | [`CAK232SUDL2ZTCO3FX5BFZVDQXQTOISY7X3Z7XW47K4MI2M5OTZR7NEU`](https://stellar.expert/explorer/testnet/contract/CAK232SUDL2ZTCO3FX5BFZVDQXQTOISY7X3Z7XW47K4MI2M5OTZR7NEU) |
| Approval desk (stand-in) | [`CC3JASJHPPTRBM3EVT2U6QYTJQ3IX2EI4YJMWBVJF7MNL55PX5DAQZG4`](https://stellar.expert/explorer/testnet/contract/CC3JASJHPPTRBM3EVT2U6QYTJQ3IX2EI4YJMWBVJF7MNL55PX5DAQZG4) |
| Price feed (stand-in) | [`CBVLITLWZXJS5JUQ65QD7IOBCBLOG7MMAW7PGY3IPJF42TOJUQI4GYYS`](https://stellar.expert/explorer/testnet/contract/CBVLITLWZXJS5JUQ65QD7IOBCBLOG7MMAW7PGY3IPJF42TOJUQI4GYYS) |
| tSPXU (stand-in) | [`CC6RDVMUW3GIKKDBKNZDY3BBVIIVD7MP6VQIW6TJTIFYSQBUMMG7BOP2`](https://stellar.expert/explorer/testnet/contract/CC6RDVMUW3GIKKDBKNZDY3BBVIIVD7MP6VQIW6TJTIFYSQBUMMG7BOP2) |
| tTECH (stand-in) | [`CDN5ZEYRG5LWJWILOKILG2W5NCQBQGKGGBZA5MG2YCMU7MFUOIVOGMB4`](https://stellar.expert/explorer/testnet/contract/CDN5ZEYRG5LWJWILOKILG2W5NCQBQGKGGBZA5MG2YCMU7MFUOIVOGMB4) |
| tEQTY (stand-in) | [`CAQZP2PQWBHNAD5PACJQX2NMGJV2DAU7IX5BBWEW7JAYZZJ527R623CW`](https://stellar.expert/explorer/testnet/contract/CAQZP2PQWBHNAD5PACJQX2NMGJV2DAU7IX5BBWEW7JAYZZJ527R623CW) |
| tLNGV (stand-in) | [`CDHBWJ3XGTXJ4XJBJGFOWGCEKQPHY3CJWQSVGDAHTMASM27FIBVLWIPT`](https://stellar.expert/explorer/testnet/contract/CDHBWJ3XGTXJ4XJBJGFOWGCEKQPHY3CJWQSVGDAHTMASM27FIBVLWIPT) |

Issuer of the test copies: `GBLTYZRYGSGQBLSEOC3VRBHBYESAAGLWGFLIDRJKYYSFTB32YZ7USEO5`.

The demo creates fresh contracts from the same code each time, so its IDs differ.

## What is real and what is a stand-in

| Part | Status |
|---|---|
| Trades on the exchange, exit rounds, approval rules | Real, on Stellar testnet |
| Wallet and offer counts for the real funds | Real, read from Stellar mainnet |
| Fund price history | Real weekly closes from Twelve Data, saved when we run `npm run history` |
| USDC price check | Real: [Reflector](https://reflector.network)'s testnet oracle |
| USDC | Circle's test token, bought with test XLM. No value |
| tSPXU, tTECH, tEQTY, tLNGV | **Stand-ins.** Test tokens issued by us that hold nothing |
| Approval | **Stand-in.** A contract that approves anyone who asks |
| Prices | **Stand-ins.** We publish the real funds' last close, when we run `npm run prices` |
| Offers | **Stand-in.** A script of ours posts them |
| Accounts opened with **Start free** | Real testnet accounts. Their keys are kept in the browser, which is only safe for test money. Real money needs a sign-in that can be recovered |
| Test buyer | A second testnet key kept in your browser, so one person can try a round |

## Design choices

- **Settling costs the same however many people order.** Orders are added into 41 discount steps as they arrive, so settlement never loops over users. The worst case we measured uses about 24 million instructions, against a limit of 400 million.
- **Buyers pay their own discount.** If the largest discount applied to everyone, one tiny order at 2% could drag down the price for all sellers.
- **Buyers can't cancel.** Otherwise someone could show a large bid and withdraw it just before closing.
- **Rounding always favours the contract**, so it can pay everyone.

## Known limits

- As with any regulated asset, the issuer can withdraw an account's approval. That includes the exit contract's own balance.
- Offers are only as deep as whoever posts them. Today that is our script.
- Exit rounds run on one fund per contract. Here that is tSPXU.
- The publisher of the fund value is trusted. The 1% limit on change per round and each user's own discount limit reduce the damage from a bad value, but don't remove it.
- If the fund's value really moves more than 1% between settled rounds, rounds are refunded until a new contract is deployed. That is the price of having no owner.
- Orders are public while a round is open.
- A buyer who loses approval before collecting can't receive tokens until they are approved again.
- We haven't yet confirmed demand with a fund issuer or holder, or that an issuer's rules allow holders to sell to each other.

## Where things are

| Folder | Contents |
|---|---|
| `contracts/exit` | The exit round contract |
| `contracts/index` | An index fund contract from an earlier version. The app no longer uses it |
| `contracts/test-gate`, `contracts/test-nav` | The stand-in approval desk and value feed |
| `model` | The Python model used to check the contract |
| `shared`, `scripts`, `web` | Testnet code, the demo and the web app |
| `docs` | [Product requirements](docs/PRD.md) and [technical spec](docs/SPEC.md) |

## Earlier work

The idea comes from earlier Stacka research, which included a Python model and a Solidity prototype of a batch market. Everything in this repository was written for this hackathon in December 2026, including the Rust contract and its Python model. Claude, an AI assistant, helped write it.

The Beeline name, logo, web address and visual style come from the author's earlier [Beeline project for Solana](https://github.com/dev-doji/beeline-relay), which previews a sale and alerts on price. This is a separate project for Stellar: its code, including the web pages, was not copied from that one.

## Licence

[MIT](LICENSE)

## Borrow and earn (test network)

`contracts/lend` is one USDC pool: borrow against the test funds without selling them, or lend and
earn the interest. Fees are in [docs/FEES.md](docs/FEES.md). It is not audited. Add it to a deployed
market with `npm run build:contracts` then `node scripts/lend.mjs`; run that again after `npm run deploy`.

The Treasury bills page reads Etherfuse's real tokens from Stellar's main network. It cannot buy or
borrow against them yet.
