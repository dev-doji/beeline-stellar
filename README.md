# Beeline

**Buy tokenized assets on Stellar, borrow against them without selling, and earn by lending.** Built for Stellar Hacks: Full Orbit.

**Try it: [usebeeline.xyz](https://usebeeline.xyz)** (the app is at [usebeeline.xyz/trade](https://usebeeline.xyz/trade/)). Choose **Sign in**, then **Start free without a wallet**: there is nothing to install.

**Trading, borrowing, earning and exit rounds run on the test network with test money. The stock funds are test copies.** The Treasury bills page is different: it uses Stellar's main network, and buys and sells real bill tokens with **real money** from your own wallet. Nothing here has been audited.

## The problem

Tokenized assets are arriving on Stellar, but holding one is often all you can do with it. WisdomTree's stock fund tokens (SPXU, TECH, EQTY, LNGV) are held by wallets the issuer has approved, and when we checked on 25 December 2026 none of the four had a single offer against USDC on Stellar's exchange. Someone who needs money has to find a buyer, or wait.

Beeline has no tie to WisdomTree or Etherfuse and cannot trade WisdomTree's tokens: only the issuer can approve who holds them. We show what an issuer could switch on, using test copies. We have not yet confirmed with an issuer or a holder that they want it.

## Who it is for

- **People holding a tokenized fund who need cash** and don't want to sell it, or can't find a buyer.
- **People with spare USDC** who want interest from loans backed by those funds, or to buy a fund slightly below its value in an exit round.
- **People new to crypto:** one tap opens an account, amounts can be shown in local money, and there are no rounds or contracts to learn.
- **Fund issuers,** who decide who may hold their token and could switch this on for those people.

## Check it yourself

On [usebeeline.xyz/trade](https://usebeeline.xyz/trade/), with nothing installed:

1. **Sign in** and choose **Start free without a wallet**. Wait for the test money.
2. **Stocks:** tap a fund and buy $100 of it.
3. **Borrow:** lock some US 500, choose 15, 30 or 90 days, borrow dollars, then repay.
4. **Earn:** lend some dollars, then take them out.
5. **Market:** list a few units just under the cheapest listing, or buy someone's listing.
6. **Transfer:** on a fund's page, send some units to another Stellar address that already holds that fund.
7. **Sell:** on US 500 choose **Sell**, then **MAX**. It is more than buyers can take, so it joins an exit round and pays out by itself within about eight minutes.

Each action shows a **View receipt** link to the transaction on testnet. **Bills** is separate and spends real money: you can check a price there without a wallet or paying anything.

## What you can do

| Page | What it does | Status |
|---|---|---|
| **Stocks** | Four stock funds in one list. Each has its own page to buy, sell, transfer to another address or borrow against it, at any hour | Test network |
| **Borrow** | Lock some of a fund, get dollars, repay and get it back. You see the price at which it would be sold before you borrow | Test network |
| **Earn** | Lend dollars to the pool and receive the interest borrowers pay | Test network |
| **Bills** | US and Mexican government bill tokens: live price, history, and buying, selling or transferring from your own wallet | **Real money**, main network |
| **Market** | Put your fund units up at your own price, or buy what others are selling, using Stellar's built-in exchange | Test network |
| **Portfolio** | What you own, owe and have lent, and your history | Test network |

If buyers can't take a whole US 500 sale at a fair price, the sale goes into an **exit round**, where every accepted seller gets the same price.

## Borrowing and lending

`contracts/lend` is one pool of USDC.

- Borrow up to **50%** of your collateral's value. The loan can be closed once the debt passes **65%**, by anyone, who receives collateral worth 8% more than the debt. The rest stays with the borrower.
- A loan runs for **15, 30 or 90 days**. The longer term costs more: 1%, 3% or 6% a year on top of the pool's rate, charged for the whole term when you borrow and not returned for repaying early. Borrowing more restarts the chosen term for the whole loan. A loan still unpaid 3 days after its date can be closed like one past its limit, even if it is well covered.
- The borrowing rate is 3% a year when nothing is lent, 10% when 80% of the pool is lent, and rises steeply to 60% after that, so lenders can get out.
- Lenders receive 85% of the interest. The other 15% is kept as reserves, which take losses before lenders do.
- Without a fresh price nothing new is lent, but loans can still be repaid.

## Real bills with real USDC

On a bill's page you can swap USDC for Etherfuse's USTRY or CETES, and back, with the [Varial](https://www.freighter.app) wallet set to Main Net. It is one transaction on Stellar's own exchange: no Beeline contract, no fee, and Beeline never holds anything. You can also transfer bills to another wallet that has added that token. Borrowing against them is not available.

Offers there come and go. Beeline will not offer you an order that is more than 1.5% worse than Etherfuse's own value for the bill, and the transaction fills within 0.3% of the price you saw or does nothing. **The wallet step has not yet been tried with real funds.** Nothing here is audited. Etherfuse decides [who may hold its tokens](https://support.etherfuse.com/articles/3574756725-where-stablebonds-are-available) and can take them back.

## Nigerian Treasury bills: coming soon

We found no real Nigerian Treasury bill token on Stellar, so the app does not offer one. `contracts/bill` is a tested contract for the day an issuer holding real bills exists: it sells a bill below face value, pays face value on its date, and refuses a sale it could not pay. The screens for it are in the web code but switched off, because no bill is deployed for them. `node scripts/ngbill.mjs --demo` runs a three-minute example on the test network. It is not audited.

### How Beeline earns

A 0.5% fee on each loan, 15% of the interest and 2% of the debt when a bad loan is closed. A fee on fund trades is planned but not built. Worked examples, including what these do **not** add up to, are in [docs/FEES.md](docs/FEES.md).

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

The demo covers trading and exit rounds, not lending. It takes about six minutes, because it waits for real rounds to close on testnet. It creates its own accounts and contracts, then prints a transaction link for every step:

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

Open http://localhost:5173/trade/ choose **Sign in**, then **Start free without a wallet**. There is nothing to install: it opens a real Stellar testnet account with test money in it. To use your own wallet, choose **Varial wallet** in the same window, which needs the [Varial](https://www.freighter.app) extension (formerly Freighter) set to Testnet. Your wallet then asks you to approve each step: adding test money, buying, selling, borrowing and transferring. **Sign in** is at the top of the app.

- **Borrow and Earn:** buy some of a fund first, then borrow against it. Lend from **Earn**.
- **Trade now:** tap a fund, enter an amount, check the summary and confirm. The first purchase of a fund also gets the account approved to hold it.
- **Selling more than buyers can take:** just sell. The app puts it into the fund's exit round, shows the time left and finishes it, with nothing else to do. To see this, sell **MAX** of the US 500 units a new account starts with. A test buyer joins by itself. Only US 500 has rounds; for the other funds the unsold part waits as an offer.

The offers on the exchange come from a test market maker. The Market page leaves them out and shows only what people have listed; the maker's offers are used when you buy or sell on a fund's page. To refill them on your own deployment, run `npm run market`.

No environment variables are needed. One optional part is switched off on the live site: a naira cash-out panel (`api/switch.js`, `CashOut.jsx`) that appears only when `SWITCH_SANDBOX_KEY` is set, and was built for Switch's sandbox, so no money moves. **It does not work today:** on 27 December 2026 Switch answered that Stellar USDC is supported neither for cashing out nor for buying with naira.

### Tests

```
npm test
```

This also needs [Rust](https://rustup.rs) and Python 3. The first run compiles everything and takes a few minutes.

| Test | Checks |
|---|---|
| Contract rules | Every function and every refusal, including each price check |
| Bills | Never sold without the money to pay it, paid only from its date, no one pays more than they signed for |
| Real-money guard | A price far from fair value is never sent to the wallet |
| Lending | Loan terms and overdue loans, interest, fees, repaying, closing bad loans, losses, stale prices and who may act |
| Random rounds | Nobody trades outside their limit, and the contract never owes more than it holds |
| Cross-check | Rust, JavaScript and a separate Python model agree exactly on 1,500 rounds |

To rebuild and deploy your own copy, install [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.0.1, then:

```
rustup target add wasm32v1-none
npm run build:contracts
npm run deploy
node scripts/lend.mjs
npm run market
```

The new contract IDs go into `deployments/testnet.json`, which the app and the demo both read. Do this if testnet has been reset, because a reset deletes the contracts below.

## On testnet

| Contract | ID |
|---|---|
| Exit rounds (tSPXU) | [`CAK232SUDL2ZTCO3FX5BFZVDQXQTOISY7X3Z7XW47K4MI2M5OTZR7NEU`](https://stellar.expert/explorer/testnet/contract/CAK232SUDL2ZTCO3FX5BFZVDQXQTOISY7X3Z7XW47K4MI2M5OTZR7NEU) |
| Lending pool | [`CDVXTWTXPI7D3RVJWCAILUL43GTEQPK2UZA6BGBNO6IMUIR7PMPAPTID`](https://stellar.expert/explorer/testnet/contract/CDVXTWTXPI7D3RVJWCAILUL43GTEQPK2UZA6BGBNO6IMUIR7PMPAPTID) |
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
| Trades, loans, lending, exit rounds, approval rules | Real transactions, on Stellar testnet |
| Treasury bill prices, offers and holders (USTRY, CETES) | Real, read from Stellar mainnet. Beeline cannot lend against them |
| Buying and selling USTRY and CETES | **Real money**, on Stellar mainnet, signed by your own wallet |
| Wallet and offer counts for the real funds | Real, read from Stellar mainnet |
| Fund price history | Real weekly closes from Twelve Data, saved when we run `npm run history` |
| USDC price check | Real: [Reflector](https://reflector.network)'s testnet oracle |
| USDC | Circle's test token, bought with test XLM. No value |
| tSPXU, tTECH, tEQTY, tLNGV | **Stand-ins.** Test tokens issued by us that hold nothing |
| Approval | **Stand-in.** A contract that approves anyone who asks |
| Prices | **Stand-ins.** We publish the real funds' last close, when we run `npm run prices` |
| Offers on the test network | **Stand-in.** A script of ours posts them |
| The USDC first put into the lending pool | **Stand-in.** Ours, so there is something to borrow |
| The standing loan | **Stand-in.** A test account of ours borrowed $12,000 from the pool, so **Earn** shows a rate with something lent out |
| Accounts opened with **Start free without a wallet** | Real testnet accounts. Their keys are kept in the browser, which is only safe for test money. Real money needs a sign-in that can be recovered |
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
- The lending pool trusts the same price publisher. A wrong price could close good loans or allow bad ones.
- A price that falls faster than loans are closed loses reserves first, then lenders' money.
- Lenders can only take out what is not lent out.
- Real lending would need an audit, licences and each issuer's approval.

## What's next

None of this is in the app.


- **Hold your stocks anywhere, borrow on Stellar.** Stocks stay locked on Solana, Base or Ethereum, a messaging service such as Axelar or LayerZero tells Stellar, and the loan is paid out in USDC there. It depends on each issuer allowing a contract to hold its token, on selling collateral safely while stock markets are closed, and on audits of both sides. We would start with one token from one chain, on test networks.
- **Real bills as collateral.** This needs an audit and a price that cannot be moved by one trade on a thin market.
- **Nigerian Treasury bills,** when an issuer holding real ones exists.
- **Real stock funds,** when an issuer approves ordinary buyers.

## Where things are

| Folder | Contents |
|---|---|
| `api` | The optional cash-out server function |
| `contracts/bill` | A Treasury bill contract, not yet in the app |
| `contracts/lend` | The lending pool |
| `contracts/exit` | The exit round contract |
| `contracts/test-gate`, `contracts/test-nav` | The stand-in approval desk and value feed |
| `model` | The Python model used to check the contract |
| `shared`, `scripts`, `web` | Testnet code, the demo and the web app |
| `docs` | [Fees](docs/FEES.md). [Earlier plans](docs/earlier), written when the project was only exit rounds |

## Earlier work

The idea comes from earlier Stacka research, which included a Python model and a Solidity prototype of a batch market. Everything in this repository was written for this hackathon in December 2026, including the Rust contracts and its Python model. Claude, an AI assistant, helped write it.

The Beeline name, logo, web address and visual style come from the author's earlier [Beeline project for Solana](https://github.com/dev-doji/beeline-relay), which previews a sale and alerts on price. This is a separate project for Stellar: its code, including the web pages, was not copied from that one.

## Licence

[MIT](LICENSE)
