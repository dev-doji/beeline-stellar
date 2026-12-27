// Add the lending pool to the testnet market already deployed, and lend it some test USDC.
//   npm run build:contracts && node scripts/lend.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { BASE_FEE, Keypair, Operation, TransactionBuilder, hash } from '@stellar/stellar-sdk'
import {
  PASSPHRASE, UNIT, USDC, USDC_CONTRACT, call, contractLink, deploy, holdings, keySigner, read, sendTestUsdc,
  server, submit
} from '../shared/testnet.js'
import { deployment } from './setup.mjs'

/** USDC the pool starts with, so that there is something to borrow. */
const SEED = 30_000n * UNIT

const root = new URL('../', import.meta.url)
const admin = Keypair.fromSecret(readFileSync(new URL('.keys/testnet-admin.txt', root), 'utf8').trim())
const signer = keySigner(admin)
const market = deployment()

const bytes = readFileSync(new URL('build/lend.wasm', root))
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
const wasm = Buffer.from(hash(bytes)).toString('hex')

// The struct's fields have their own number types, so the contract accepts them.
const config = {
  usdc: USDC_CONTRACT,
  feed: market.navFeed,
  treasury: signer.address,
  base_rate: 300,
  slope: 700,
  kink: 8000,
  jump: 5000,
  reserve_share: 1500,
  borrow_fee: 50,
  bonus: 800,
  liquidation_fee: 200,
  price_max_age: 30n * 24n * 3600n,
  min_supply: UNIT,
  min_borrow: UNIT,
  // How long a loan can run, and the extra yearly rate each length costs. web/src/lending.js has the same.
  terms: [{ days: 15, extra: 100 }, { days: 30, extra: 300 }, { days: 90, extra: 600 }]
}
const collaterals = market.assets.map(({ contract }) => ({ asset: contract, max_loan: 5000, limit: 6500 }))
const lend = await deploy(wasm, { config, collaterals }, signer)
// The pool holds the funds as collateral, so their issuer must approve it.
for (const { contract } of market.assets) await call(market.gate, 'admit', { asset: contract, who: lend }, signer)

await submit(signer, [Operation.changeTrust({ asset: USDC })])
// An earlier pool keeps its money, so an app that still points at it keeps working.
while ((await holdings(signer.address, market)).usdc < SEED) await sendTestUsdc(signer.address)
await call(lend, 'supply', { who: signer.address, amount: SEED }, signer)

writeFileSync(new URL('deployments/testnet.json', root), JSON.stringify({ ...market, wasm: { ...market.wasm, lend: wasm }, lend }, null, 2) + '\n')
console.log(`Lending contract: ${contractLink(lend)}`)
console.log(await read(lend, 'pool'))
