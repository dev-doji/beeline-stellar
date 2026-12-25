// Deploy the index fund over the listed stock tokens and add its share to the market.
//   npm run build:contracts && node scripts/index-fund.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { Asset, BASE_FEE, Keypair, Operation, TransactionBuilder, hash } from '@stellar/stellar-sdk'
import {
  PASSPHRASE, UNIT, call, deploy, format, fundWithFriendbot, keySigner, read, server, stellarAsset, submit
} from '../shared/testnet.js'
import { createAssetContract, deployment } from './setup.mjs'

const CODE = 'BIX'
/** What one share is worth on the day it is set up, split equally between the stocks. */
const START = 100n * UNIT

const root = new URL('../', import.meta.url)
const market = deployment()
if (market.index) throw new Error(`The index fund is already deployed: ${market.index}`)
const admin = Keypair.fromSecret(readFileSync(new URL('.keys/testnet-admin.txt', root), 'utf8').trim())
const signer = keySigner(admin)

const bytes = readFileSync(new URL('build/index_fund.wasm', root))
const upload = new TransactionBuilder(await server.getAccount(admin.publicKey()), { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
  .addOperation(Operation.uploadContractWasm({ wasm: bytes })).setTimeout(300).build()
const prepared = await server.prepareTransaction(upload)
prepared.sign(admin)
const sent = await server.sendTransaction(prepared)
if (sent.status !== 'PENDING') throw new Error(`Upload was not accepted: ${sent.status}`)
const done = await server.pollTransaction(sent.hash, { attempts: 30 })
if (done.status !== 'SUCCESS') throw new Error(`Upload failed: ${done.status}`)
const wasm = Buffer.from(hash(bytes)).toString('hex')

// The share gets an issuer of its own, which is locked once the fund controls the token.
const issuer = keySigner(Keypair.random())
await fundWithFriendbot(issuer.address)
const share = await createAssetContract(new Asset(CODE, issuer.address), signer)

const stocks = market.assets.filter((a) => a.kind === 'stock')
const parts = []
for (const { contract } of stocks) {
  const { price } = await read(market.navFeed, 'lastprice', { asset: stellarAsset(contract) })
  parts.push({ token: contract, per_share: (START * UNIT) / (BigInt(stocks.length) * price) })
}
const index = await deploy(wasm, { share, parts, feed: market.navFeed }, signer)
for (const { contract } of stocks) await call(market.gate, 'admit', { asset: contract, who: index }, signer)
await call(share, 'set_admin', { new_admin: index }, issuer)
// Nobody can sign for the issuer after this, so only the fund can create shares.
await submit(issuer, [Operation.setOptions({ masterWeight: 0 })])

const entry = { code: CODE, name: 'Beeline Index of US and Nigerian stocks', kind: 'index', region: 'MIX', issuer: issuer.address, contract: share }
writeFileSync(new URL('deployments/testnet.json', root),
  JSON.stringify({ ...market, wasm: { ...market.wasm, index_fund: wasm }, index, assets: [...market.assets, entry] }, null, 2) + '\n')
console.log(`Index fund: ${index}`)
console.log(`One share is worth $${format(await read(index, 'value'))} today.`)
