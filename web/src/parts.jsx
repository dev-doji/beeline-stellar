/** The pieces the market lists and the asset pages share. */
import { useState } from 'react'

export const dollars = (n, places = 2) => `$${n.toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places })}`
export const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}%`
const day = (time) => new Date(time).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** An amount as typed, without the zeros the network pads it with: "3502.1500000" becomes "3502.15". */
export const trim = (amount) => (amount.includes('.') ? amount.replace(/\.?0+$/, '') : amount)

/** Holds a large number and shrinks its text so all of it stays inside the box. */
export const Fit = ({ text, children }) => <span className="fit" style={{ '--chars': Math.max(1, String(text).length) }}>{children}</span>

/** A round badge and short name, as a token is shown beside an amount. */
export const Pill = ({ coin, label }) => <span className="token">{coin}<span>{label}</span></span>

/** One "You pay" or "You receive" box. Without `onChange` it only shows a result. */
export function Field({ id, label, value, onChange, token, hint, onMax, sign }) {
  return (
    <div className="well">
      <label className="ask" htmlFor={id}>{label}</label>
      <div className="amount">
        {sign && <span className="sign" aria-hidden="true">$</span>}
        <Fit text={value}>
          {onChange
            ? <input id={id} inputMode="decimal" autoComplete="off" placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} />
            : <output id={id} className="out">{value || '—'}</output>}
        </Fit>
        {token}
      </div>
      {(hint || onMax) && (
        <div className="under">
          <span>{hint}</span>
          {onMax && <button type="button" className="max" onClick={onMax}>MAX</button>}
        </div>
      )}
    </div>
  )
}

/** Buy, Sell, Transfer and Borrow. */
export function Tabs({ value, onChange }) {
  return (
    <div className="tabs" role="group" aria-label="What to do">
      {[['buy', 'Buy'], ['sell', 'Sell'], ['transfer', 'Transfer'], ['borrow', 'Borrow']].map(([key, label]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>
      ))}
    </div>
  )
}

/** A price line with period buttons. `points` are { time, price }, one a week, oldest first. */
export function PriceChart({ points, name, caption }) {
  const [weeks, setWeeks] = useState(53)
  if (!points || points.length < 2) return <div className="chart-space" />
  const shown = points.slice(-weeks)
  const prices = shown.map((p) => p.price)
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  const x = (i) => (i / (shown.length - 1)) * 600
  const y = (price) => 190 - ((price - low) / (high - low || 1)) * 170
  const line = shown.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.price).toFixed(1)}`).join('')
  const [first, last] = [shown[0], shown.at(-1)]
  return (
    <figure className="chart">
      <svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img"
        aria-label={`${name}: ${dollars(first.price)} on ${day(first.time)}, ${dollars(last.price)} on ${day(last.time)}.`}>
        <path className="area" d={`${line}L600 200L0 200Z`} />
        <path className="line" d={line} />
      </svg>
      <div className="head note"><span>{day(first.time)}</span><span>{day(last.time)}</span></div>
      <div className="ranges" role="group" aria-label="Period">
        {[['1M', 5], ['3M', 13], ['6M', 26], ['1Y', 53]].map(([label, n]) => (
          <button key={label} type="button" aria-pressed={weeks === n} onClick={() => setWeeks(n)}>{label}</button>
        ))}
      </div>
      <figcaption className="note">{caption}</figcaption>
    </figure>
  )
}
