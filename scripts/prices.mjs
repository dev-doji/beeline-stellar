// Set the stock tokens' test prices to the latest market close: US stocks from Twelve Data,
// Nigerian stocks from NGN Market, turned into dollars at its naira rate.
// Keys go in .keys/twelvedata.txt and .keys/ngxpulse.txt (the NGN Market key).
// Run: npm run prices, then npm run market. The free NGN Market plan allows 3,000 calls a month;
// one run makes four.
import { readFileSync } from 'node:fs'
import { Keypair } from '@stellar/stellar-sdk'
import { UNIT, call, format, keySigner, stellarAsset, toUnits } from '../shared/testnet.js'
import { deployment } from './setup.mjs'

const secret = (name) => readFileSync(new URL(`../.keys/${name}`, import.meta.url), 'utf8').trim()
const US = { tTSLA: 'TSLA', tAAPL: 'AAPL', tNVDA: 'NVDA' }
const NG = { tDANGCEM: 'DANGCEM', tMTNN: 'MTNN', tGTCO: 'GTCO' }

async function ask(url, key, who) {
  // The key goes in a header, so it stays out of URLs.
  const response = await fetch(url, { headers: { Authorization: key } })
  if (!response.ok) throw new Error(`${who} refused the request (${response.status}). Check the key and its limit.`)
  const body = await response.json()
  if (body.code || body.success === false) throw new Error(`${who} refused the request. Check the key and its limit.`)
  return body
}

/** [token code, price in dollars as text, where it came from] */
async function usPrices() {
  const quotes = await ask(`https://api.twelvedata.com/quote?symbol=${Object.values(US).join(',')}`, `apikey ${secret('twelvedata.txt')}`, 'Twelve Data')
  return Object.entries(US).map(([code, ticker]) => {
    const close = Number(quotes[ticker]?.close)
    if (!(close > 0)) throw new Error(`No price came back for ${ticker}.`)
    return [code, close.toFixed(2), `${ticker} close on ${quotes[ticker].datetime}`]
  })
}

async function nigerianPrices() {
  const get = (path) => ask(`https://api.ngnmarket.com/v1${path}`, `Bearer ${secret('ngxpulse.txt')}`, 'NGN Market')
  const nairaPerDollar = (await get('/forex/current')).data.rates.find((r) => r.currency === 'USD')?.rate
  if (!(nairaPerDollar > 0)) throw new Error('No naira rate came back.')
  const prices = []
  for (const [code, ticker] of Object.entries(NG)) {
    const company = (await get(`/companies?search=${ticker}`)).data.data.find((c) => c.symbol === ticker)
    if (!(company?.price > 0)) throw new Error(`No price came back for ${ticker}.`)
    prices.push([code, (company.price / nairaPerDollar).toFixed(4),
      `${ticker} N${company.price} on ${company.last_updated.slice(0, 10)}, at N${nairaPerDollar} a dollar`])
  }
  return prices
}

// Fetch everything before writing anything.
const prices = [...await usPrices(), ...await nigerianPrices()]
const market = deployment()
const admin = keySigner(Keypair.fromSecret(secret('testnet-admin.txt')))
for (const [code, dollars, source] of prices) {
  const price = toUnits(dollars)
  const { contract } = market.assets.find((a) => a.code === code)
  await call(market.navFeed, 'grow', { asset: stellarAsset(contract), price, bps_a_year: 0 }, admin)
  console.log(`${code}: $${format(price, 4)} (${source})`)
}
