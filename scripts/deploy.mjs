// Upload the Wasm in build/ and create the market the web app uses.
//   npm run build:contracts && npm run deploy
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { BASE_FEE, Keypair, Operation, TransactionBuilder, hash } from '@stellar/stellar-sdk'
import { PASSPHRASE, contractLink, fundWithFriendbot, keySigner, server } from '../shared/testnet.js'
import { ASSETS, createMarket } from './setup.mjs'

const root = new URL('../', import.meta.url)

async function upload(name, keypair) {
  const bytes = readFileSync(new URL(`build/${name}.wasm`, root))
  const account = await server.getAccount(keypair.publicKey())
  const built = new TransactionBuilder(account, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
    .addOperation(Operation.uploadContractWasm({ wasm: bytes }))
    .setTimeout(300)
    .build()
  const tx = await server.prepareTransaction(built)
  tx.sign(keypair)
  const sent = await server.sendTransaction(tx)
  if (sent.status !== 'PENDING') throw new Error(`Uploading ${name} was not accepted: ${sent.status}`)
  const done = await server.pollTransaction(sent.hash, { attempts: 30 })
  if (done.status !== 'SUCCESS') throw new Error(`Uploading ${name} failed: ${done.status}`)
  return Buffer.from(hash(bytes)).toString('hex')
}

const admin = Keypair.random()
await fundWithFriendbot(admin.publicKey())
// The key only controls the stand-ins. It is kept in an ignored folder.
mkdirSync(new URL('.keys/', root), { recursive: true })
writeFileSync(new URL('.keys/testnet-admin.txt', root), admin.secret())

const wasm = {}
for (const name of ['exit', 'test_gate', 'test_nav']) {
  wasm[name] = await upload(name, admin)
  console.log(`uploaded ${name}: ${wasm[name]}`)
}
const market = await createMarket(wasm, keySigner(admin), { roundSecs: 300, voidWaitSecs: 300, assets: ASSETS })
mkdirSync(new URL('deployments/', root), { recursive: true })
writeFileSync(
  new URL('deployments/testnet.json', root),
  JSON.stringify({ network: 'testnet', created: new Date().toISOString(), admin: admin.publicKey(), wasm, ...market }, null, 2) + '\n'
)
console.log(`Market contract: ${contractLink(market.exit)}`)
