import { useLocal } from './currency.js'
import { money } from './Markets.jsx'
import { worthOf } from './money.js'

/** The user's money at the top of every page: the total, what it is made of, and the split drawn as a bar. */
export function Summary({ wallet, state, account, getMoney, connect, busy }) {
  const local = useLocal()
  const { inRounds, total } = worthOf(state, account)
  const invested = total === undefined ? undefined : total - account.usdc - inRounds
  if (!wallet) {
    return (
      <section className="summary welcome" aria-label="Your money">
        <div>
          <h2>Buy and sell stock funds</h2>
          <p className="note">Start with free test money. Nothing to install.</p>
        </div>
        <p className="note">Have a Stellar wallet? <button type="button" className="link" disabled={busy} onClick={connect}>Connect it</button></p>
      </section>
    )
  }
  const parts = [['cash', 'Cash', account?.usdc], ['funds', 'In stock funds', invested], ...(inRounds > 0n ? [['selling', 'Being sold', inRounds]] : [])]
  const share = (value) => (total ? Number((value * 1000n) / total) / 10 : 0)
  return (
    <section className="summary" aria-label="Your money">
      <dl>
        <div className="total-money">
          <dt>Total balance</dt>
          <dd>{money(total)}</dd>
          {local(total) && <dd className="local">{local(total)}</dd>}
        </div>
        {parts.map(([key, label, value]) => (
          <div key={key}>
            <dt><i className={key} aria-hidden="true" />{label}</dt>
            <dd>{money(value)}</dd>
            {local(value) && <dd className="local">{local(value)}</dd>}
          </div>
        ))}
      </dl>
      {total > 0n && (
        <div className="split-bar" aria-hidden="true">
          {parts.map(([key, , value]) => <span key={key} className={key} style={{ width: `${share(value)}%` }} />)}
        </div>
      )}
      <button type="button" className="add-here" disabled={busy} onClick={getMoney}>Add test money</button>
      {local(1n) !== null && <p className="credit">Local amounts are estimates. <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates by Exchange Rate API</a></p>}
    </section>
  )
}
