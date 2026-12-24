// The whole product on Stellar testnet, in three short rounds. Needs only Node:
//   npm install && npm run demo
import { Keypair, Operation } from '@stellar/stellar-sdk'
import {
  Side, UNIT, USDC_CONTRACT, assetOf, balance, call, contractLink, fundWithFriendbot, format, holdings, keySigner,
  networkTime, offerOperation, percent, practiceAccount, read, stellarAsset, submit, summary, tradeNow, txLink
} from '../shared/testnet.js'
import { START_NAV, createMarket, deployment } from './setup.mjs'

const ROUND = 90
const started = Date.now()
const say = (text = '') => console.log(text)
const heading = (text) => say(`\n\x1b[1m${text}\x1b[0m`)
let checks = 0

function check(ok, text) {
  if (!ok) throw new Error(`Check failed: ${text}`)
  checks++
  say(`  ✓ ${text}`)
}

async function step(text, action) {
  const { result, hash } = await action
  say(`  ${text}\n    ${txLink(hash)}`)
  return result
}

async function waitUntil(time, why) {
  const left = time - (await networkTime())
  if (left > 0) say(`  … waiting about ${left}s ${why}`)
  while ((await networkTime()) < time) await new Promise((r) => setTimeout(r, 2000))
}

async function refused(code, action, text) {
  const error = await action.then(() => null, (e) => e)
  if (error?.code !== code) throw new Error(`Expected refusal ${code}, got: ${error?.message ?? 'success'}`)
  check(true, `${text}: "${error.message}"`)
}

heading('Setting up')
say('  Creating test accounts, buying test USDC and creating fresh contracts (about a minute)…')
const admin = keySigner(Keypair.random())
await fundWithFriendbot(admin.address)
const market = await createMarket(deployment().wasm, admin, { roundSecs: ROUND, voidWaitSecs: 20 })
const { exit, fund, navFeed } = market
const [ada, bola, one, two] = await Promise.all([1, 2, 3, 4].map(() => practiceAccount(market, ['BTBILL'])))
const outsider = await practiceAccount()
say(`  Market contract ${contractLink(exit)}`)
say(`  Fund asset      ${contractLink(fund)}  (stand-in)`)
say(`  Fund value feed ${contractLink(navFeed)}  (stand-in)`)
say('  USDC            Circle test USDC, priced by Reflector')

const sell = (who, tokens, max_step) =>
  step(`sells ${tokens} fund units, accepting up to ${percent(max_step)} off`,
    call(exit, 'sell', { from: who.address, units: BigInt(tokens) * UNIT, max_step }, who.signer))
const buy = (who, dollars, min_step) =>
  step(`offers $${dollars}, wanting ${percent(min_step)} off`,
    call(exit, 'buy', { from: who.address, cash: BigInt(dollars) * UNIT, min_step }, who.signer))
const collect = (n, who, side, name) =>
  step(`${name} collects`, call(exit, 'collect', { round: n, owner: who.address, side }, who.signer))
const closes = async (n) => Number((await read(exit, 'round', { n })).closes)

/** Settle once the round has closed and return its outcome. */
async function settle(n) {
  await waitUntil(await closes(n), 'for the round to close')
  await step('settled', call(exit, 'settle', {}, admin))
  const { outcome } = await read(exit, 'round', { n })
  const s = summary(outcome)
  say(`  Sold ${format(outcome.units)} of ${format(outcome.supply)} tokens at $${format(s.price, 4)} each, ` +
    `${s.discountPercent.toFixed(2)}% below the fund value`)
  return outcome
}

heading('Round 1: a normal day')
await Promise.all([sell(ada, 600, 20), sell(bola, 400, 10), buy(one, 800, 4), buy(two, 600, 12)])
await refused(1009, call(exit, 'buy', { from: outsider.address, cash: 10n * UNIT, min_step: 0 }, outsider.signer),
  'An unapproved buyer is refused')
let outcome = await settle(1)
check(outcome.units === 1000n * UNIT, 'Everything offered was sold')
const [a, b] = [await collect(1, ada, Side.Sell, 'Ada'), await collect(1, bola, Side.Sell, 'Bola')]
check((a.usdc * 400n - b.usdc * 600n) / 1000n === 0n, `Same price for both: Ada $${format(a.usdc)}, Bola $${format(b.usdc)}`)
await Promise.all([collect(1, one, Side.Buy, 'First buyer'), collect(1, two, Side.Buy, 'Second buyer')])
await refused(1012, call(exit, 'collect', { round: 1, owner: ada.address, side: Side.Sell }, ada.signer),
  'Collecting twice is refused')

heading('Round 2: a crowded day, not enough cash')
await sell(bola, 4000, 10) // Bola is first in the queue. It makes no difference.
await Promise.all([sell(ada, 6000, 20), buy(one, 2000, 4)])
outcome = await settle(2)
const [a2, b2] = [await collect(2, ada, Side.Sell, 'Ada'), await collect(2, bola, Side.Sell, 'Bola')]
const share = (offered, receipt) => Number(((offered * UNIT - receipt.tokens) * 10_000n) / (offered * UNIT)) / 100
check(share(6000n, a2) === share(4000n, b2), `Both sold the same share, ${share(6000n, a2)}%, although Bola was first`)
check(a2.tokens > 0n && b2.tokens > 0n, 'Unsold tokens came back')

heading('Round 3: the fund value goes stale')
const before = await balance(fund, ada.address)
const cashBefore = await balance(USDC_CONTRACT, two.address)
await Promise.all([sell(ada, 100, 20), buy(two, 100, 4)])
await step('the feed publishes a value that is two hours old',
  call(navFeed, 'publish', { asset: stellarAsset(fund), price: START_NAV, timestamp: BigInt((await networkTime()) - 7200) }, admin))
const closing = await closes(3)
await waitUntil(closing, 'for the round to close')
await refused(1022, call(exit, 'settle', {}, admin), 'Settlement is refused')
await waitUntil(closing + 20, 'before it can be cancelled')
await step('anyone can now cancel the round', call(exit, 'cancel_round', {}, outsider.signer))
await Promise.all([collect(3, ada, Side.Sell, 'Ada'), collect(3, two, Side.Buy, 'Second buyer')])
check((await balance(fund, ada.address)) === before, 'Ada has every fund token back')
check((await balance(USDC_CONTRACT, two.address)) === cashBefore, 'The buyer has all their USDC back')

heading('Trading at once on Stellar\'s exchange')
const bill = assetOf(market, 'BTBILL')
await step('Ada offers 100 fund units for sale at $1.05 each',
  submit(ada.signer, [offerOperation(bill, false, 100n * UNIT, START_NAV)]))
await submit(outsider.signer, [Operation.changeTrust({ asset: bill })])
const blocked = await tradeNow(outsider.signer, bill, true, 10n * UNIT, 0n).then(() => null, (e) => e)
check(/not approved/.test(blocked?.message), `The exchange itself refuses an unapproved buyer: "${blocked?.message}"`)
const held = (await holdings(one.address, market)).assets.BTBILL.units
await step('an approved buyer spends $52.50 and is filled at once', tradeNow(one.signer, bill, true, (525n * UNIT) / 10n, 49n * UNIT))
check((await holdings(one.address, market)).assets.BTBILL.units - held === 50n * UNIT, 'The buyer received 50 units')

heading(`Done: ${checks} checks passed in ${Math.round((Date.now() - started) / 1000)}s`)
