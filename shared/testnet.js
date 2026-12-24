// Everything the demo script and the web app both need to talk to Stellar testnet.
import { Asset, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder, contract, rpc } from '@stellar/stellar-sdk'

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
  1009: 'This account is not approved to hold the fund token.',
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
  1027: 'USDC is more than 1% away from $1.'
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
export async function read(contractId, method, args) {
  const c = await client(contractId)
  try {
    return resultOf(await c[method](args))
  } catch (e) {
    throw toError(e)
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

/** Let the account hold test USDC, and buy some with test XLM on Stellar's exchange. */
export async function getUsdc(signer, xlm = '4000') {
  const account = await horizon.loadAccount(signer.address)
  const transaction = new TransactionBuilder(account, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: USDC }))
    .addOperation(Operation.pathPaymentStrictSend({
      sendAsset: Asset.native(), sendAmount: xlm, destination: signer.address, destAsset: USDC, destMin: '1'
    }))
    .setTimeout(300) // generous, because computer clocks can be a minute off
    .build()
  const { signedTxXdr } = await signer.signTransaction(transaction.toXDR(), {
    networkPassphrase: PASSPHRASE, address: signer.address
  })
  const signed = TransactionBuilder.fromXDR(signedTxXdr, PASSPHRASE)
  return (await horizon.submitTransaction(signed)).hash
}

/** A new account with test XLM, test USDC and, if a fund is given, approval and fund tokens. */
export async function practiceAccount(fund, keypair = Keypair.random()) {
  const signer = keySigner(keypair)
  await fundWithFriendbot(signer.address)
  await getUsdc(signer)
  if (fund) await call(fund, 'faucet', { to: signer.address }, signer)
  return { keypair, signer, address: signer.address }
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
  if (!match) throw new Error('Enter a number with at most 7 decimals.')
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
