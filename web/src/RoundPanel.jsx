import { ERRORS, contractLink, format, summary } from '../../shared/testnet.js'
import { market } from './useMarket.js'

const sum = (list) => list.reduce((a, b) => a + b, 0n)

export function clock(seconds) {
  const left = Math.max(0, Math.ceil(seconds))
  const [h, m, s] = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
  return (h ? [h, m, s] : [m, s]).map((part, i) => (i ? String(part).padStart(2, '0') : part)).join(':')
}

function age(price, now) {
  const seconds = Math.max(0, now - Number(price.timestamp))
  if (seconds < 90) return 'just now'
  return seconds < 5400 ? `${Math.round(seconds / 60)} min ago` : `${Math.round(seconds / 3600)} hours ago`
}

/** Seconds after closing before a stuck round can be cancelled. Matches scripts/deploy.mjs. */
const VOID_WAIT = 300

export function RoundPanel({ state, now, wallet, busy, send }) {
  const { n, round, preview, nav, usdc } = state
  const closes = Number(round.closes)
  const [offered, wanted] = [sum(round.sells), sum(round.buys)]
  const empty = offered === 0n && wanted === 0n
  const closed = now >= closes
  const problem = preview.problem ? ERRORS[preview.problem] : ''
  const estimate = summary(preview.outcome)

  return (
    <section className="panel round" aria-labelledby="round-title">
      <div className="head">
        <h2 id="round-title">Round {n}</h2>
        {closed && empty && <p className="when">Starts when someone joins</p>}
        {closed && !empty && <p className="when">{problem ? 'Closed, waiting for a good price' : 'Closed, ready to finish'}</p>}
        {!closed && <p className="when">Closes in <strong>{clock(closes - now)}</strong></p>}
      </div>

      <dl className="facts">
        <div>
          <dt>Fund value</dt>
          <dd>{nav ? `$${format(nav.price, 4)}` : 'Missing'}</dd>
          <dd className="note">{nav ? `Updated ${age(nav, now)}` : ''}</dd>
        </div>
        <div>
          <dt>Digital dollar</dt>
          <dd>{usdc ? `$${format(usdc.price / 10n ** 7n, 4)}` : 'Missing'}</dd>
          <dd className="note">{usdc ? `Reflector, ${age(usdc, now)}` : ''}</dd>
        </div>
        <div><dt>For sale</dt><dd>{format(offered)}</dd><dd className="note">units</dd></div>
        <div><dt>Money from buyers</dt><dd>${format(wanted)}</dd><dd className="note">cash</dd></div>
      </dl>

      <p className={problem ? 'check bad' : 'check good'}>
        {problem ? `Trading is stopped. ${problem}` : 'Price checks pass.'}
      </p>

      <div className="estimate">
        <h3>If it ended now</h3>
        {problem ? (
          <p>It would be refused until the price check passes. Orders stay locked, and can be refunded if this lasts.</p>
        ) : estimate ? (
          <p>
            Sellers get <strong>${format(estimate.price, 4)}</strong> a unit, {estimate.discountPercent.toFixed(2)}% below
            the fund value. Accepted sellers sell <strong>{estimate.soldPercent.toFixed(1)}%</strong> of what they offered.
          </p>
        ) : (
          <p>{empty ? 'Nobody has joined yet.' : 'Nothing would sell yet. Buyers and sellers have not agreed on a price.'}</p>
        )}
      </div>

      <div className="actions">
        {closed && !empty && problem && now >= closes + VOID_WAIT && (
          <button disabled={busy || !wallet} onClick={() => send('Cancelling the round…', 'cancel_round', {}, `Round ${n} is cancelled. Take everything back above.`)}>
            Cancel round and refund
          </button>
        )}
      </div>
      {closed && !empty && problem && now < closes + VOID_WAIT && (
        <p className="note">If this lasts, anyone can cancel the round and refund everyone in {clock(closes + VOID_WAIT - now)}.</p>
      )}
      <p className="note"><a href={contractLink(market.exit)} target="_blank" rel="noreferrer">See the contract that runs the round</a></p>
    </section>
  )
}
