import { useLocal } from './currency.js'
import { money } from './Markets.jsx'
import { worthOf } from './money.js'
import { market } from './useMarket.js'

/** The band under the top bar: the user's money at a glance. */
export function Summary({ wallet, state, account, getMoney, connect, busy }) {
  const local = useLocal()
  const { worth, inRounds, total } = worthOf(state, account)
  const invested = total === undefined ? undefined : total - account.usdc
  const stat = (label, value, main) => (
    <div className={main ? 'stat main' : 'stat'}>
      <dt>{label}</dt>
      <dd>{money(value)}</dd>
      {local(value) && <dd className="local">{local(value)}</dd>}
    </div>
  )
  return (
    <section className="band" aria-label="Your money">
      <div className="inner">
        {!wallet ? (
          <div className="welcome">
            <h2>Buy and sell stock funds</h2>
            <p>Start with free test money. Nothing to install.</p>
          </div>
        ) : <dl>
          {stat('Your money', total, true)}
          {stat('Cash', account?.usdc)}
          {stat('In stock funds', invested)}
          {inRounds > 0n && stat('Being sold', inRounds)}
        </dl>}
        <div className="side-actions">
          {wallet ? (
            <button type="button" disabled={busy} onClick={getMoney}>Add test money</button>
          ) : (
            <p>Have a Stellar wallet? <button type="button" className="link" disabled={busy} onClick={connect}>Connect it</button></p>
          )}
          {local(1n) !== null && <p className="credit">Estimates. <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates by Exchange Rate API</a></p>}
        </div>
      </div>
    </section>
  )
}
