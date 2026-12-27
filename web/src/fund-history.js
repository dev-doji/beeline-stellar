// The real funds' weekly closes, saved by scripts/history.mjs from Twelve Data.
import { REAL } from './assets.js'
import history from './fund-history.json'

export const weeklyOf = (code) => history[REAL[code].ticker].map((p) => ({ time: Date.parse(`${p.date}T00:00:00Z`), price: p.close }))

/** How much a fund's price changed over the saved year, in percent. */
export function yearChange(code) {
  const prices = weeklyOf(code).slice(-53)
  return (prices.at(-1).price / prices[0].price - 1) * 100
}
