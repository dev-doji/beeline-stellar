// Create a full set of contracts on testnet: stand-in fund, stand-in value feed, and Exit.
import { readFileSync } from 'node:fs'
import { REFLECTOR, UNIT, USDC_CONTRACT, call, deploy, otherAsset, stellarAsset } from '../shared/testnet.js'

const file = new URL('../deployments/testnet.json', import.meta.url)
export const deployment = () => JSON.parse(readFileSync(file, 'utf8'))

export const START_NAV = 10_500_000n // $1.05
const GROWTH_BPS = 450 // 4.50% a year, made up

/** `admin` runs the stand-ins. It has no power over the Exit contract. */
export async function createMarket(wasm, admin, { roundSecs, voidWaitSecs }) {
  const [fund, navFeed] = [
    await deploy(wasm.test_fund, { admin: admin.address }, admin),
    await deploy(wasm.test_nav, { publisher: admin.address }, admin)
  ]
  await call(navFeed, 'grow', { asset: stellarAsset(fund), price: START_NAV, bps_a_year: GROWTH_BPS }, admin)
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
  const exit = await deploy(wasm.exit, { config, starting_nav: START_NAV }, admin)
  await call(fund, 'set_allowed', { account: exit, allowed: true }, admin)
  return { exit, fund, navFeed }
}
