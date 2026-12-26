// Everything the demo script and the web app both need to talk to Stellar testnet.
import {
  Asset, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder, contract, rpc, Contract, scValToNative
} from '@stellar/stellar-sdk'

export const PASSPHRASE = Networks.TESTNET
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const HORIZON_URL = 'https://horizon-testnet.stellar.org'
export const USDC = new Asset('USDC', 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5')
export const USDC_CONTRACT = USDC.contractId(PASSPHRASE)
export const REFLECTOR = 'CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63'

export const UNIT = 10_000_000n
export const STEP_BPS = 5
export const Side = { Sell: 0, Buy: 1 }
export const Status = { Open: 0, Settled: 1, Void: 2 }

export const server = new rpc.Server(RPC_URL)
export const horizon = new Horizon.Server(HORIZON_URL)

/** Error codes from contracts/exit/src/types.rs, in plain words. */
export const ERRORS = {
  1001: 'The contract settings are not valid.',
  1002: 'Enter an amount above zero.',
  1003: 'Choose a discount between 0% and 2%.',
  1004: 'That order is too small. The minimum is about $1.',
  1005: 'That order is too large.',
  1006: 'This round has closed. Settle it to start the next one.',
  1007: 'This round is still open.',
  1008: 'It is too early to cancel this round.',
  1009: 'This account is not approved to hold this asset.',
  1010: 'You already have an order this round with a different discount. Use the same one.',
  1011: 'There is no order to act on.',
  1012: 'This order has already been collected.',
  1013: 'That round does not exist.',
  1020: 'The fund value is missing.',
  1021: 'The fund value is not a sensible number.',
  1022: 'The fund value is too old.',
  1023: 'The fund value is dated in the future.',
  1024: 'The fund value moved more than 1% since the last settled round.',
  1025: 'The USDC price is missing.',
  1026: 'The USDC price is too old.',
  1027: 'USDC is more than 1% away from $1.',
  2001: 'Enter an amount above zero.',
  2002: 'The fund\'s mix is not valid.',
  2003: 'A price is missing.'
}

export class ContractError extends Error {
  constructor(code) {
    super(ERRORS[code] ?? `The token refused the transfer (error ${code}). Check the balance.`)
    this.code = code
  }
}

/** A signer that holds its key in memory, for test accounts. */
export function keySigner(keypair) {
  return { address: keypair.publicKey(), ...contract.basicNodeSigner(keypair, PASSPHRASE) }
}

const clients = new Map()

/** A contract client. The contract's interface is fetched once and reused. */
export async function client(contractId, signer) {
  if (!clients.has(contractId)) {
    const loading = contract.Client.from({ contractId, rpcUrl: RPC_URL, networkPassphrase: PASSPHRASE })
    clients.set(contractId, loading.then((c) => c.spec))
    loading.catch(() => clients.delete(contractId))
  }
  const spec = await clients.get(contractId)
  return new contract.Client(spec, {
    contractId,
    rpcUrl: RPC_URL,
    networkPassphrase: PASSPHRASE,
    publicKey: signer?.address,
    signTransaction: signer?.signTransaction,
    signAuthEntry: signer?.signAuthEntry
  })
}

/** The value a call returns. Throws a ContractError if the contract refused. */
function resultOf(tx) {
  const refused = /Error\(Contract, #(\d+)\)/.exec(tx.simulation?.error ?? '')
  if (refused) throw new ContractError(Number(refused[1]))
  return unwrap(tx.result)
}

const unwrap = (result) => (typeof result?.unwrap === 'function' ? result.unwrap() : result)

function toError(cause) {
  if (cause instanceof ContractError) return cause
  const text = String(cause?.message ?? cause)
  const code = /Error\(Contract, #(\d+)\)/.exec(text)?.[1]
  return code ? new ContractError(Number(code)) : new Error(text)
}

/** Read from a contract without a transaction. */
async function ask(contractId, method, args) {
  const c = await client(contractId)
  try {
    return resultOf(await c[method](args))
  } catch (e) {
    throw toError(e)
  }
}

// The public server refuses reads when many arrive at once ("preflight queue full"), so
// send a few at a time and try a refused one again.
const AT_ONCE = 6
let running = 0
const waiting = []

export async function read(contractId, method, args) {
  while (running >= AT_ONCE) await new Promise((free) => waiting.push(free))
  running++
  try {
    for (let tries = 1; ; tries++) {
      try {
        return await ask(contractId, method, args)
      } catch (error) {
        if (tries === 4 || !/queue full|retry later/i.test(error.message)) throw error
        await new Promise((r) => setTimeout(r, tries * 700))
      }
    }
  } finally {
    running--
    waiting.shift()?.()
  }
}

/** Call a contract in a signed transaction. Returns `{ result, hash }`. */
export async function call(contractId, method, args, signer) {
  const c = await client(contractId, signer)
  try {
    const tx = await c[method](args)
    resultOf(tx) // a refusal shows up when simulating, before anything is sent
    const sent = await tx.signAndSend({ force: true })
    return { result: unwrap(sent.result), hash: sent.sendTransactionResponse.hash }
  } catch (e) {
    throw toError(e)
  }
}

/** Create a contract from Wasm that is already on the network. */
export async function deploy(wasmHash, args, signer) {
  const tx = await contract.Client.deploy(args, {
    wasmHash,
    rpcUrl: RPC_URL,
    networkPassphrase: PASSPHRASE,
    publicKey: signer.address,
    signTransaction: signer.signTransaction
  })
  const sent = await tx.signAndSend()
  return sent.result.options.contractId
}

export async function fundWithFriendbot(address) {
  await server.fundAddress(address)
}

/** Why Stellar's exchange said no, in plain words. */
export const TRADE_ERRORS = {
  op_under_dest_min: 'The price moved, or there are not enough offers for that amount. Try a smaller one.',
  op_too_few_offers: 'There are not enough offers for that amount.',
  op_underfunded: 'You do not have enough for that.',
  op_not_authorized: 'This account is not approved for this asset.',
  op_src_not_authorized: 'This account is not approved for this asset.',
  op_no_trust: 'This account is not approved for this asset.',
  op_src_no_trust: 'This account is not approved for this asset.',
  op_buy_not_authorized: 'This account is not approved for this asset.',
  op_sell_not_authorized: 'This account is not approved for this asset.',
  op_buy_no_trust: 'This account is not approved for this asset.',
  op_sell_no_trust: 'This account is not approved for this asset.',
  op_cross_self: 'That would trade with your own offer. Cancel that offer first.',
  op_low_reserve: 'Not enough test XLM to keep another offer open.',
  op_line_full: 'That is more than this account can hold.'
}

/** Sign and send ordinary (non-contract) operations in one transaction. Returns `{ hash }`. */
export async function submit(signer, operations) {
  const account = await horizon.loadAccount(signer.address)
  const builder = new TransactionBuilder(account, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
  for (const operation of operations) builder.addOperation(operation)
  const transaction = builder.setTimeout(300).build() // generous, because computer clocks can be a minute off
  const { signedTxXdr } = await signer.signTransaction(transaction.toXDR(), {
    networkPassphrase: PASSPHRASE, address: signer.address
  })
  try {
    const sent = await horizon.submitTransaction(TransactionBuilder.fromXDR(signedTxXdr, PASSPHRASE))
    return { hash: sent.hash }
  } catch (cause) {
    const codes = cause.response?.data?.extras?.result_codes
    const code = codes?.operations?.find((c) => c !== 'op_success') ?? codes?.transaction
    const error = new Error(TRADE_ERRORS[code] ?? (code ? `Stellar refused the transaction (${code}).` : cause.message))
    error.code = code
    throw error
  }
}

/** A throwaway account with test XLM. Making it early saves a wait later. */
export async function moneyHelper() {
  const helper = keySigner(Keypair.random())
  await fundWithFriendbot(helper.address)
  return helper
}

/**
 * Send test USDC to an account that already trusts it, without spending that account's XLM:
 * a throwaway account is filled by friendbot, buys the USDC and delivers it. It also tops up
 * an account that is too low on XLM to pay fees and hold more assets.
 */
export async function sendTestUsdc(address, ready = moneyHelper()) {
  const helper = await ready
  const { balances } = await horizon.loadAccount(address)
  const xlm = Number(balances.find((b) => b.asset_type === 'native').balance)
  return submit(helper, [
    ...(xlm < 100 ? [Operation.payment({ destination: address, asset: Asset.native(), amount: '500' })] : []),
    Operation.pathPaymentStrictSend({
      sendAsset: Asset.native(), sendAmount: '4000', destination: address, destAsset: USDC, destMin: '1'
    })
  ])
}

/** Let the account hold test USDC and any `trust` assets, and buy USDC with test XLM. */
export async function getUsdc(signer, { xlm = '4000', trust = [] } = {}) {
  return submit(signer, [
    ...[USDC, ...trust].map((asset) => Operation.changeTrust({ asset })),
    Operation.pathPaymentStrictSend({
      sendAsset: Asset.native(), sendAmount: xlm, destination: signer.address, destAsset: USDC, destMin: '1'
    })
  ])
}

export const assetOf = (market, code) => new Asset(code, market.assets?.find((a) => a.code === code)?.issuer ?? market.issuer)

/** What `join` gives a practice account. */
export const GRANT = 10_000n * UNIT

/** A new account with test XLM and USDC. Given a market, it is also approved for `codes` and gets units. */
export async function practiceAccount(market, codes = [], keypair = Keypair.random()) {
  const signer = keySigner(keypair)
  await fundWithFriendbot(signer.address)
  await getUsdc(signer, { trust: codes.map((code) => assetOf(market, code)) })
  for (const code of codes) {
    const { contract: token } = market.assets.find((a) => a.code === code)
    await call(market.gate, 'join', { asset: token, who: signer.address, amount: GRANT }, signer)
  }
  return { keypair, signer, address: signer.address }
}

/** Amounts on the classic ledger are decimal strings with 7 places. */
export const decimal = (units) => `${units / UNIT}.${String(units % UNIT).padStart(7, '0')}`

/** Offers from others on Stellar's exchange, best first. `amount` is in asset units. */
export async function orderBook(asset) {
  const book = await horizon.orderbook(asset, USDC).call()
  const level = (amountOf) => ({ price, amount }) => {
    const p = toUnits(Number(price).toFixed(7))
    return { price: p, amount: amountOf(toUnits(amount), p) }
  }
  return {
    asks: book.asks.map(level((amount) => amount)),
    bids: book.bids.map(level((cash, price) => (cash * UNIT) / price)) // bids are quoted in USDC
  }
}

/**
 * What trading now would give, walking the order book. Buying spends `amount` USDC and
 * returns asset units; selling spends asset units and returns USDC. `filled` says
 * whether the offers cover the whole amount.
 */
export function quote(book, buying, amount) {
  let left = amount
  let got = 0n
  for (const { price, amount: size } of buying ? book.asks : book.bids) {
    if (left === 0n) break
    const takes = buying ? (size * price) / UNIT : size
    const used = left < takes ? left : takes
    got += buying ? (used * UNIT) / price : (used * price) / UNIT
    left -= used
  }
  return { got, filled: left === 0n && got > 0n }
}

/** Trade at once against existing offers, or not at all. */
export function tradeNow(signer, asset, buying, amount, minimum) {
  return submit(signer, [Operation.pathPaymentStrictSend({
    sendAsset: buying ? USDC : asset, sendAmount: decimal(amount), destination: signer.address,
    destAsset: buying ? asset : USDC, destMin: decimal(minimum > 0n ? minimum : 1n)
  })])
}

/** Leave an offer on the exchange for `amount` asset units at `price` USDC each. */
export function offerOperation(asset, buying, amount, price) {
  return buying
    ? Operation.manageBuyOffer({ selling: USDC, buying: asset, buyAmount: decimal(amount), price: decimal(price) })
    : Operation.manageSellOffer({ selling: asset, buying: USDC, amount: decimal(amount), price: decimal(price) })
}

export const cancelOperation = (offer) => Operation.manageSellOffer({
  selling: offer.selling, buying: offer.buying, amount: '0', price: offer.price, offerId: offer.id
})

const toAsset = (a) => (a.asset_type === 'native' ? Asset.native() : new Asset(a.asset_code, a.asset_issuer))

/** The account's open offers, described from the asset's side. */
export async function openOffers(address) {
  const { records } = await horizon.offers().forAccount(address).limit(100).call()
  return records.map((r) => {
    const selling = toAsset(r.selling)
    const buying = toAsset(r.buying)
    const isBuy = selling.equals(USDC)
    // A buy offer is stored as USDC for sale, priced in asset per USDC.
    const price = toUnits(isBuy ? (r.price_r.d / r.price_r.n).toFixed(7) : Number(r.price).toFixed(7))
    const amount = isBuy ? (toUnits(r.amount) * UNIT) / price : toUnits(r.amount)
    return { id: r.id, selling, buying, price: r.price_r, side: isBuy ? 'buy' : 'sell',
      asset: isBuy ? buying : selling, each: price, amount }
  })
}

/** XLM, USDC and asset holdings of an account, and which assets it is approved for. */
export async function holdings(address, market) {
  const account = await horizon.loadAccount(address).catch((e) => {
    if (e.response?.status === 404) return { balances: [] } // not created yet
    throw e
  })
  const line = (asset) => account.balances.find((b) => b.asset_code === asset.code && b.asset_issuer === asset.issuer)
  const assets = Object.fromEntries(market.assets.map(({ code }) => {
    const found = line(assetOf(market, code))
    return [code, { approved: Boolean(found?.is_authorized), units: found ? toUnits(found.balance) : 0n }]
  }))
  const usdc = line(USDC)
  return { usdc: usdc ? toUnits(usdc.balance) : 0n, assets }
}

/** USDC or fund token balance, in base units. */
export async function balance(token, address) {
  try {
    return await read(token, 'balance', { id: address })
  } catch {
    return 0n // no trustline yet
  }
}

/** Seconds since 1970 according to the network, which decides when a round closes. */
export async function networkTime() {
  const ledger = await server.getLatestLedger()
  return Number(ledger.closeTime ?? Math.floor(Date.now() / 1000))
}

export const otherAsset = (symbol) => ({ tag: 'Other', values: [symbol] })
export const stellarAsset = (address) => ({ tag: 'Stellar', values: [address] })

export function toUnits(text) {
  const match = /^(\d+)(?:\.(\d{0,7}))?$/.exec(String(text).trim().replaceAll(',', ''))
  if (!match) throw new Error('Enter a number, like 25 or 25.50.')
  return BigInt(match[1]) * UNIT + BigInt((match[2] ?? '').padEnd(7, '0'))
}

export function format(units, decimals = 2) {
  const scale = 10n ** BigInt(7 - decimals)
  const rounded = units / scale // round down: never show more than there is
  const text = rounded.toString().padStart(decimals + 1, '0')
  const whole = decimals ? text.slice(0, -decimals) : text
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',')
  return decimals ? `${grouped}.${text.slice(-decimals)}` : grouped
}

export const percent = (step) => `${((step * STEP_BPS) / 100).toFixed(2)}%`
export const txLink = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`
export const contractLink = (id) => `https://stellar.expert/explorer/testnet/contract/${id}`

/** Average price and discount of a finished round, or null if nothing traded. */
export function summary(outcome) {
  if (outcome.units === 0n) return null
  const price = (outcome.cash * UNIT) / outcome.units
  return {
    price,
    discountPercent: (Number(outcome.nav - price) / Number(outcome.nav)) * 100,
    soldPercent: (Number(outcome.units) / Number(outcome.supply)) * 100
  }
}

/** Division of non-negative numbers, rounded up. */
const divUp = (a, b) => (a + b - 1n) / b

/** What an order pays under an outcome. The same rule as contracts/exit/src/clearing.rs. */
export function payout(outcome, side, amount, step) {
  const o = outcome
  const accepted = o.units > 0n && (side === Side.Sell ? step >= o.cut : step <= o.last)
  if (side === Side.Sell) {
    if (!accepted) return { tokens: amount, usdc: 0n }
    return { tokens: amount - divUp(amount * o.units, o.supply), usdc: (amount * o.cash) / o.supply }
  }
  if (!accepted) return { tokens: 0n, usdc: amount }
  if (step < o.last) {
    const price = (o.nav * BigInt(10_000 - step * STEP_BPS)) / 10_000n
    return { tokens: (amount * UNIT) / price, usdc: 0n }
  }
  return {
    tokens: (amount * o.last_units) / o.last_total,
    usdc: amount - divUp(amount * o.last_cash, o.last_total)
  }
}

/**
 * Every published price, and the index fund's mix, in one request. Reading them through
 * the contracts takes one request each, which is slow when the public server is. This
 * repeats the arithmetic of `lastprice` (contracts/test-nav) and `value` (contracts/index).
 */
export async function publishedPrices(market) {
  const contracts = [market.navFeed, market.index].filter(Boolean)
  const { entries } = await server.getLedgerEntries(...contracts.map((id) => new Contract(id).getFootprint()))
  const stored = entries.flatMap((e) => e.val.contractData.val.instance.storage ?? [])
    .map((e) => [scValToNative(e.key), scValToNative(e.val)])
  const now = BigInt(Math.floor(Date.now() / 1000))
  const parts = stored.find(([key]) => key[0] === 'Parts')?.[1] ?? []
  const prices = {}
  for (const [key, source] of stored) {
    if (key[0] !== 'Source' || key[1][0] !== 'Stellar') continue
    const [kind, { price, timestamp }, bps] = source
    prices[key[1][1]] = kind === 'Growing' ? price + (price * BigInt(bps) * (now - timestamp)) / (10_000n * 31_536_000n) : price
  }
  const values = {}
  for (const { code, kind, contract } of market.assets) {
    if (kind !== 'index') values[code] = prices[contract]
    else if (parts.length && parts.every((part) => prices[part.token] !== undefined)) {
      values[code] = parts.reduce((sum, part) => sum + (part.per_share * prices[part.token]) / UNIT, 0n)
    }
  }
  return { values, parts }
}
