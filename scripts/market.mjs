// STAND-IN market maker: posts buy and sell offers around each asset's value on Stellar's
// exchange, so there is someone to trade with. Run it again to refill: npm run market
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Keypair, Operation } from '@stellar/stellar-sdk'
import {
  GRANT, UNIT, USDC, assetOf, call, cancelOperation, decimal, format, fundWithFriendbot, holdings, keySigner,
  offerOperation, openOffers, read, sendTestUsdc, stellarAsset, submit
} from '../shared/testnet.js'
import { deployment } from './setup.mjs'

/** Distance from the value, in basis points, for each price level. */
const SPREADS = { fund: [20n, 50n, 100n], equity: [50n, 100n, 200n] }
/** USDC worth of each offer. */
const SIZE = 2_000n * UNIT

const market = deployment()
const keyFile = new URL('../.keys/testnet-fund-maker.txt', import.meta.url)
mkdirSync(new URL('../.keys/', import.meta.url), { recursive: true })
let secret
try {
  secret = readFileSync(keyFile, 'utf8').trim()
} catch {
  secret = Keypair.random().secret()
  writeFileSync(keyFile, secret)
}
const maker = keySigner(Keypair.fromSecret(secret))

await fundWithFriendbot(maker.address).catch(() => {}) // already created
let has = await holdings(maker.address, market)

// Take the old offers down first, so their cash and units are free again.
const mine = await openOffers(maker.address)
if (mine.length) await submit(maker, mine.map(cancelOperation))

const trust = market.assets.map(({ code }) => assetOf(market, code))
await submit(maker, [USDC, ...trust].map((asset) => Operation.changeTrust({ asset })))
// Enough for every buy offer (four funds, three levels each), with a little to spare.
while (has.usdc < SIZE * 13n) {
  await sendTestUsdc(maker.address)
  has = await holdings(maker.address, market)
}
const valueOf = async ({ contract }) => (await read(market.navFeed, 'lastprice', { asset: stellarAsset(contract) })).price

// The desk hands out at most GRANT at a time.
for (const asset of market.assets) {
  // Units for three sell offers, with some to spare.
  const units = (SIZE * 7n * UNIT) / (2n * await valueOf(asset))
  while (!has.assets[asset.code].approved || has.assets[asset.code].units < units) {
    await call(market.gate, 'join', { asset: asset.contract, who: maker.address, amount: GRANT }, maker)
    has = await holdings(maker.address, market)
  }
}

const offers = []
for (const listed of market.assets) {
  const { code, kind } = listed
  const price = await valueOf(listed)
  const asset = assetOf(market, code)
  for (const spread of SPREADS[kind]) {
    for (const buying of [true, false]) {
      const each = (price * (10_000n + (buying ? -spread : spread))) / 10_000n
      offers.push(offerOperation(asset, buying, (SIZE * UNIT) / each, each))
    }
  }
  console.log(`${code}: value $${format(price, 4)}, ${SPREADS[kind].length} offers each side`)
}
await submit(maker, offers)
has = await holdings(maker.address, market)
console.log(`Offers posted by ${maker.address}. It holds ${decimal(has.usdc)} test USDC.`)
