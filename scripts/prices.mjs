// Set the test copies' prices to the real funds' latest close, from Twelve Data.
// The key goes in .keys/twelvedata.txt. Run: npm run prices, then npm run market.
import { readFileSync } from 'node:fs'
import { Keypair } from '@stellar/stellar-sdk'
import { call, format, keySigner, stellarAsset, toUnits } from '../shared/testnet.js'
import { deployment } from './setup.mjs'

const secret = (name) => readFileSync(new URL(`../.keys/${name}`, import.meta.url), 'utf8').trim()
const FUNDS = { tSPXU: 'SPXUX', tTECH: 'TECHX', tEQTY: 'EQTYX', tLNGV: 'LNGVX' }

// The key goes in a header, so it stays out of URLs.
const response = await fetch(`https://api.twelvedata.com/quote?symbol=${Object.values(FUNDS).join(',')}`,
  { headers: { Authorization: `apikey ${secret('twelvedata.txt')}` } })
const quotes = response.ok ? await response.json() : {}
// Check every price before writing any.
const prices = Object.entries(FUNDS).map(([code, ticker]) => {
  const close = Number(quotes[ticker]?.close)
  if (!(close > 0)) throw new Error(`No price came back for ${ticker}. Check the key and its limit.`)
  return [code, toUnits(close.toFixed(2)), `${ticker} close on ${quotes[ticker].datetime}`]
})

const market = deployment()
const admin = keySigner(Keypair.fromSecret(secret('testnet-admin.txt')))
for (const [code, price, source] of prices) {
  const { contract } = market.assets.find((a) => a.code === code)
  await call(market.navFeed, 'grow', { asset: stellarAsset(contract), price, bps_a_year: 0 }, admin)
  console.log(`${code}: $${format(price, 4)} (${source})`)
}
