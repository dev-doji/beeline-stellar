// Create the testnet market: stand-in assets, approval gate, value feed and the exit contract.
import { readFileSync } from 'node:fs'
import { Asset, AuthRequiredFlag, AuthRevocableFlag, BASE_FEE, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import {
  PASSPHRASE, REFLECTOR, UNIT, USDC_CONTRACT, call, deploy, otherAsset, server, stellarAsset, submit
} from '../shared/testnet.js'

const file = new URL('../deployments/testnet.json', import.meta.url)
export const deployment = () => JSON.parse(readFileSync(file, 'utf8'))

export const START_NAV = 10_500_000n // $1.05

const usd = (cents) => (BigInt(cents) * UNIT) / 100n

/**
 * Test tokens with no claim on anything. The stock tokens carry real tickers so the app can
 * show each company's market history; their test values were set by hand.
 * Only the treasury fund has exit rounds.
 */
export const ASSETS = [
  { code: 'BTBILL', name: 'Beeline Test Treasury Fund', kind: 'fund', value: START_NAV, growth: 450, region: 'US' },
  { code: 'BEQ', name: 'Beeline Test Stock Fund', kind: 'equity', value: usd(10_000), growth: 0, region: 'US' },
  { code: 'tTSLA', name: 'Test token for Tesla', kind: 'stock', value: usd(39_350), growth: 0, region: 'US' },
  { code: 'tAAPL', name: 'Test token for Apple', kind: 'stock', value: usd(34_570), growth: 0, region: 'US' },
  { code: 'tNVDA', name: 'Test token for Nvidia', kind: 'stock', value: usd(14_180), growth: 0, region: 'US' },
  { code: 'NGTB', name: 'Test Nigerian Treasury Bill Fund', kind: 'bills', value: usd(100), growth: 0, region: 'NG' },
  { code: 'tDANGCEM', name: 'Test token for Dangote Cement', kind: 'stock', value: usd(50), growth: 0, region: 'NG' },
  { code: 'tMTNN', name: 'Test token for MTN Nigeria', kind: 'stock', value: usd(30), growth: 0, region: 'NG' },
  { code: 'tGTCO', name: 'Test token for GTCO', kind: 'stock', value: usd(10), growth: 0, region: 'NG' }
]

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
