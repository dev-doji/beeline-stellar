// Create the testnet market: stand-in assets, approval gate, value feed and the exit contract.
import { readFileSync } from 'node:fs'
import { Asset, AuthRequiredFlag, AuthRevocableFlag, BASE_FEE, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import {
  PASSPHRASE, REFLECTOR, UNIT, USDC_CONTRACT, call, deploy, otherAsset, server, stellarAsset, submit
} from '../shared/testnet.js'

const file = new URL('../deployments/testnet.json', import.meta.url)
export const deployment = () => JSON.parse(readFileSync(file, 'utf8'))

const usd = (cents) => (BigInt(cents) * UNIT) / 100n

/**
 * Test copies of four WisdomTree stock fund tokens that exist on Stellar mainnet. They have no
 * claim on anything and no tie to WisdomTree. Each starts at the real fund's close on
 * 24 December 2026; `npm run prices` updates it. The first one has exit rounds.
 */
export const ASSETS = [
  { code: 'tSPXU', name: 'Test copy of the WisdomTree 500 fund', kind: 'fund', value: usd(1973), growth: 0 },
  { code: 'tTECH', name: 'Test copy of the WisdomTree Technology & Innovation 100 fund', kind: 'equity', value: usd(2557), growth: 0 },
  { code: 'tEQTY', name: 'Test copy of the WisdomTree Siegel Global Equity fund', kind: 'equity', value: usd(1439), growth: 0 },
  { code: 'tLNGV', name: 'Test copy of the WisdomTree Siegel Longevity fund', kind: 'equity', value: usd(1300), growth: 0 }
]

export const START_NAV = ASSETS[0].value

/** Put a Stellar asset on the contract side, so that contracts can hold it. */
export async function createAssetContract(asset, signer) {
  const account = await server.getAccount(signer.address)
  const built = new TransactionBuilder(account, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
    .addOperation(Operation.createStellarAssetContract({ asset }))
    .setTimeout(300)
    .build()
  const prepared = await server.prepareTransaction(built)
  const { signedTxXdr } = await signer.signTransaction(prepared.toXDR(), { networkPassphrase: PASSPHRASE })
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signedTxXdr, PASSPHRASE))
  if (sent.status !== 'PENDING') throw new Error(`Creating ${asset.code} was not accepted: ${sent.status}`)
  const done = await server.pollTransaction(sent.hash, { attempts: 30 })
  if (done.status !== 'SUCCESS') throw new Error(`Creating ${asset.code} failed: ${done.status}`)
  return asset.contractId(PASSPHRASE)
}

/**
 * `admin` issues the assets and runs the stand-ins. It has no power over the exit contract.
 * As the issuer it could stop an account holding an asset, as a regulated issuer can.
 */
export async function createMarket(wasm, admin, { roundSecs, voidWaitSecs, assets = ASSETS.slice(0, 1) }) {
  // Holders need the issuer's approval.
  await submit(admin, [Operation.setOptions({ setFlags: AuthRequiredFlag | AuthRevocableFlag })])
  const gate = await deploy(wasm.test_gate, { admin: admin.address }, admin)
  const navFeed = await deploy(wasm.test_nav, { publisher: admin.address }, admin)

  const listed = []
  for (const { code, name, kind, value, growth } of assets) {
    const token = await createAssetContract(new Asset(code, admin.address), admin)
    await call(token, 'set_admin', { new_admin: gate }, admin)
    await call(navFeed, 'grow', { asset: stellarAsset(token), price: value, bps_a_year: growth }, admin)
    listed.push({ code, name, kind, contract: token })
  }

  const fund = listed[0].contract
  const config = {
    fund,
    usdc: USDC_CONTRACT,
    nav_feed: navFeed,
    usdc_feed: REFLECTOR,
    usdc_asset: otherAsset('USDC'),
    round_secs: BigInt(roundSecs),
    void_wait_secs: BigInt(voidWaitSecs),
    nav_max_age: 3600n,
    nav_max_move_bps: 100,
    usdc_max_age: 900n,
    usdc_max_gap_bps: 100,
    min_order: UNIT
  }
  const exit = await deploy(wasm.exit, { config, starting_nav: assets[0].value }, admin)
  await call(gate, 'admit', { asset: fund, who: exit }, admin)
  return { exit, gate, navFeed, fund, issuer: admin.address, assets: listed }
}
