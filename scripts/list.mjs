// Add any asset in ASSETS that the existing market does not list yet, and drop the ones
// that are no longer there. The exit contract is not touched.  Run: node scripts/list.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { Asset, Keypair } from '@stellar/stellar-sdk'
import { call, keySigner, stellarAsset } from '../shared/testnet.js'
import { ASSETS, createAssetContract, deployment } from './setup.mjs'

const market = deployment()
const admin = keySigner(Keypair.fromSecret(readFileSync(new URL('../.keys/testnet-admin.txt', import.meta.url), 'utf8').trim()))
const listed = []
for (const { code, name, kind, value, growth, region } of ASSETS) {
  let token = market.assets.find((a) => a.code === code)?.contract
  if (!token) {
    token = await createAssetContract(new Asset(code, admin.address), admin)
    await call(token, 'set_admin', { new_admin: market.gate }, admin)
    await call(market.navFeed, 'grow', { asset: stellarAsset(token), price: value, bps_a_year: growth }, admin)
    console.log(`listed ${code}: ${token}`)
  }
  listed.push({ code, name, kind, region, contract: token })
}
// The index share is added by scripts/index-fund.mjs, not from ASSETS.
listed.push(...market.assets.filter((a) => a.kind === 'index'))
writeFileSync(new URL('../deployments/testnet.json', import.meta.url), JSON.stringify({ ...market, assets: listed }, null, 2) + '\n')
