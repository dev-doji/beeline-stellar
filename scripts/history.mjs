// Save a year of the real funds' weekly closes, from Twelve Data, for the price charts.
// TradingView's free chart does not show these funds. Run: npm run history
import { readFileSync, writeFileSync } from 'node:fs'

const key = readFileSync(new URL('../.keys/twelvedata.txt', import.meta.url), 'utf8').trim()
const tickers = ['SPXUX', 'TECHX', 'EQTYX', 'LNGVX']

// The key goes in a header, so it stays out of URLs.
const response = await fetch(`https://api.twelvedata.com/time_series?symbol=${tickers.join(',')}&interval=1week&outputsize=53`,
  { headers: { Authorization: `apikey ${key}` } })
const body = response.ok ? await response.json() : {}
const history = Object.fromEntries(tickers.map((ticker) => {
  const values = body[ticker]?.values
  if (!values?.length) throw new Error(`No history came back for ${ticker}. Check the key and its limit.`)
  return [ticker, values.map((v) => ({ date: v.datetime, close: Number(Number(v.close).toFixed(2)) })).reverse()]
}))
writeFileSync(new URL('../web/src/fund-history.json', import.meta.url), JSON.stringify(history) + '\n')
for (const [ticker, points] of Object.entries(history)) console.log(`${ticker}: ${points.length} weeks to ${points.at(-1).date}`)
