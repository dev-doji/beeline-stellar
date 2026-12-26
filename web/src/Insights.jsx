import { useState } from 'react'
import { REAL } from './assets.js'
import history from './fund-history.json'
import { RealFunds } from './RealFunds.jsx'

const day = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const RANGES = [['3M', 13], ['6M', 26], ['1Y', 53]]

/** The real fund's weekly closes, saved by scripts/history.mjs. */
function PriceChart({ ticker }) {
  const [weeks, setWeeks] = useState(53)
  const shown = history[ticker].slice(-weeks)
  const prices = shown.map((p) => p.close)
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  const x = (i) => (i / (shown.length - 1)) * 600
  const y = (price) => 170 - ((price - low) / (high - low || 1)) * 150
  const line = shown.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.close).toFixed(1)}`).join('')
  const first = shown[0]
  const last = shown.at(-1)
  const change = (last.close / first.close - 1) * 100

  return (
    <figure className="chart">
      <div className="head">
        <p><span className="big">${last.close.toFixed(2)}</span> <span className="note">{(change >= 0 ? '+' : '') + change.toFixed(2)}% since {day(first.date)}</span></p>
        <div className="ranges" role="group" aria-label="Period">
          {RANGES.map(([label, n]) => <button key={label} type="button" aria-pressed={weeks === n} onClick={() => setWeeks(n)}>{label}</button>)}
        </div>
      </div>
      <svg viewBox="0 0 600 180" preserveAspectRatio="none" role="img"
        aria-label={`${ticker}: $${first.close.toFixed(2)} on ${day(first.date)}, $${last.close.toFixed(2)} on ${day(last.date)}.`}>
        <path className="area" d={`${line}L600 180L0 180Z`} />
        <path className="line" d={line} />
      </svg>
      <div className="head note"><span>{day(first.date)}</span><span>{day(last.date)}</span></div>
      <dl className="facts">
        <div><dt>Lowest</dt><dd>${low.toFixed(2)}</dd></div>
        <div><dt>Highest</dt><dd>${high.toFixed(2)}</dd></div>
      </dl>
      <figcaption className="note">Price at the end of each week, from Twelve Data. Past prices do not tell you future ones.</figcaption>
    </figure>
  )
}

/** How much a fund's price changed over the saved year, in percent. */
export function yearChange(code) {
  const prices = history[REAL[code].ticker].slice(-53)
  return (prices.at(-1).close / prices[0].close - 1) * 100
}

/** The real fund behind a test token: its price history, and its token on mainnet. */
export function Insights({ code }) {
  const { ticker, name } = REAL[code]
  return (
    <section className="insights" aria-label="About the fund">
      <PriceChart key={ticker} ticker={ticker} />
      <p className="note">
        This chart is the real {name} ({ticker}). What you buy here is {code}, a test copy. It is not a share of the fund.
      </p>
      <RealFunds only={code} />
    </section>
  )
}
