// The test Nigerian Treasury bill: contracts/bill. It is not a government security.
//   npm run build:contracts && node scripts/ngbill.mjs      put the one-year bill into the app
//   node scripts/ngbill.mjs --demo                          a three-minute bill, bought, resold and paid out
import { readFileSync, writeFileSync } from 'node:fs'
import { Asset, BASE_FEE, Keypair, Operation, TransactionBuilder, hash } from '@stellar/stellar-sdk'
import {
  PASSPHRASE, UNIT, USDC, USDC_CONTRACT, call, cancelOperation, contractLink, decimal, deploy, format, holdings,
  keySigner, offerOperation, openOffers, practiceAccount, read, sendTestUsdc, server, submit, txLink
} from '../shared/testnet.js'
import { createAssetContract, deployment } from './setup.mjs'

/** 364-day stop rate at the Central Bank of Nigeria's auction of 23 December 2026. */
const STOP_RATE = 0.1772
const FACE = 100_000 // naira each bill is sold for, at the day's exchange rate
const FEE_BPS = 25
/** USDC put up to cover the discount, enough to sell a few hundred bills. */
const BACKING = 4_000n * UNIT

const root = new URL('../', import.meta.url)
const admin = Keypair.fromSecret(readFileSync(new URL('.keys/testnet-admin.txt', root), 'utf8').trim())
const signer = keySigner(admin)
const market = deployment()

async function upload() {
  const bytes = readFileSync(new URL('build/bill.wasm', root))
  const built = new TransactionBuilder(await server.getAccount(signer.address), { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
    .addOperation(Operation.uploadContractWasm({ wasm: bytes }))
    .setTimeout(300)
    .build()
  const tx = await server.prepareTransaction(built)
  tx.sign(admin)
  const sent = await server.sendTransaction(tx)
  if (sent.status !== 'PENDING') throw new Error(`Uploading was not accepted: ${sent.status}`)
  const done = await server.pollTransaction(sent.hash, { attempts: 30 })
  if (done.status !== 'SUCCESS') throw new Error(`Uploading failed: ${done.status}`)
  return Buffer.from(hash(bytes)).toString('hex')
}

/** A new bill asset, run by a new bill contract, with the discount put up. */
async function createBill(wasm, code, seconds, naira) {
  const face = BigInt(Math.round((FACE / naira) * Number(UNIT)))
  const start = BigInt(Math.round(Number(face) * (1 - STOP_RATE * 364 / 365)))
  const matures = Math.floor(Date.now() / 1000) + seconds
  const contract = await createAssetContract(new Asset(code, admin.publicKey()), signer)
  const series = await deploy(wasm, {
    usdc: USDC_CONTRACT, bill: contract, issuer: signer.address,
    start_price: start, face, matures: BigInt(matures), fee: FEE_BPS
  }, signer)
  await call(contract, 'set_admin', { new_admin: series }, signer)
  await submit(signer, [Operation.changeTrust({ asset: USDC })])
  while ((await holdings(signer.address, market)).usdc < BACKING) await sendTestUsdc(signer.address)
  await call(series, 'back', { from: signer.address, amount: BACKING }, signer)
  return { code, contract, series, face, start, matures }
}

/** Buy `units` new bills from the contract. */
async function buy(bill, who, units) {
  const asset = new Asset(bill.code, admin.publicKey())
  await submit(who.signer, [Operation.changeTrust({ asset })])
  // Sign for up to face value plus the fee: the price cannot pass that, and the contract returns
  // what it does not need. A three-minute bill's price rises too fast for a tighter limit.
  const most = (units * bill.face) / UNIT * 1005n / 1000n
  return call(bill.series, 'buy', { who: who.address, units, most }, who.signer)
}

const usdcOf = async (address) => (await holdings(address, market)).usdc

async function demo(wasm, naira) {
  console.log('Making a bill that ends in three minutes…')
  const bill = await createBill(wasm, `tDEMO${String(Date.now()).slice(-6)}`, 180, naira)
  const asset = new Asset(bill.code, admin.publicKey())
  const [first, second] = [await practiceAccount(market), await practiceAccount(market)]

  const bought = await buy(bill, first, 10n * UNIT)
  console.log(`First account bought 10 bills: ${txLink(bought.hash)}`)

  // Sell half before the end date, to another holder, on Stellar's exchange.
  await submit(second.signer, [Operation.changeTrust({ asset })])
  await call(bill.series, 'open', { who: second.address }, second.signer)
  const each = (await read(bill.series, 'info')).price
  await submit(first.signer, [offerOperation(asset, false, 5n * UNIT, each)])
  const { hash: traded } = await submit(second.signer, [Operation.pathPaymentStrictReceive({
    sendAsset: USDC, sendMax: decimal((5n * UNIT * each) / UNIT + 1n), destination: second.address,
    destAsset: asset, destAmount: '5'
  })])
  console.log(`Second account bought 5 of them from the first: ${txLink(traded)}`)

  const wait = bill.matures * 1000 - Date.now() + 15_000
  console.log(`Waiting ${Math.ceil(wait / 1000)} seconds for the end date…`)
  await new Promise((r) => setTimeout(r, Math.max(0, wait)))
  for (const [name, who] of [['First', first], ['Second', second]]) {
    const before = await usdcOf(who.address)
    const { hash: paid } = await call(bill.series, 'redeem', { who: who.address, units: 5n * UNIT }, who.signer)
    console.log(`${name} account handed in 5 bills and received $${format((await usdcOf(who.address)) - before)} (5 × $${format(bill.face)}): ${txLink(paid)}`)
  }
}

async function install(wasm, naira) {
  // Replace the earlier stand-in, which had no contract behind it.
  const old = (await openOffers(signer.address)).filter((o) => o.asset.code === 'tNTB')
  if (old.length) await submit(signer, old.map(cancelOperation))

  const made = await createBill(wasm, 'tNTB27', 364 * 86_400, naira)
  const bill = {
    code: made.code,
    contract: made.contract,
    series: made.series,
    title: 'Nigeria bill',
    naira: FACE,
    matures: new Date(made.matures * 1000).toISOString().slice(0, 10),
    rate: STOP_RATE
  }
  writeFileSync(new URL('deployments/testnet.json', root),
    JSON.stringify({ ...deployment(), wasm: { ...market.wasm, bill: wasm }, bills: [bill] }, null, 2) + '\n')
  console.log(`Bill contract: ${contractLink(made.series)}`)
  console.log(`One bill: $${format(made.start, 4)} today, $${format(made.face, 4)} on ${bill.matures} (₦${naira} to the dollar)`)
}

const rates = await (await fetch('https://open.er-api.com/v6/latest/USD')).json()
const naira = rates.rates?.NGN
if (!(naira > 0)) throw new Error('No naira rate came back.')
const wasm = await upload()
await (process.argv.includes('--demo') ? demo : install)(wasm, naira)
process.exit(0)
