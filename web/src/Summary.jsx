import { useLocal } from './currency.js'
import { money } from './Markets.jsx'
import { worthOf } from './money.js'
import { Icon } from './ui.jsx'

/** The user's money at the top of every page: the total, then what it is made of, a card each. */
export function Summary({ wallet, state, account, getMoney, connect, busy }) {
  const local = useLocal()
  const { inRounds, total } = worthOf(state, account)
  const invested = total === undefined ? undefined : total - account.usdc - inRounds
  if (!wallet) {
    return (
      <section className="welcome" aria-label="Your money">
        <div>
          <h2>Buy and sell stock funds</h2>
          <p className="note">Start with free test money. Nothing to install.</p>
        </div>
        <p className="note">Have a Stellar wallet? <button type="button" className="link" disabled={busy} onClick={connect}>Connect it</button></p>
      </section>
    )
  }
  const cards = [['total', 'Total balance', total], ['cash', 'Cash', account?.usdc], ['funds', 'In stock funds', invested], ...(inRounds > 0n ? [['selling', 'Being sold', inRounds]] : [])]
  // a part that is tiny but not nothing must not read as 0%, nor nearly everything as 100%
  const percent = (part) => (part > 0 && part < 1 ? 'under 1%' : part > 99 && part < 100 ? 'over 99%' : `${Math.round(part)}%`)
  const share = (value) => (total && value !== undefined ? Number((value * 1000n) / total) / 10 : 0)
  return (
    <section className="summary" aria-label="Your money">
      <dl>
        {cards.map(([key, label, value]) => (
          <div key={key} className={`stat ${key}`}>
            <dt><span aria-hidden="true"><Icon name={key} /></span>{label}</dt>
            <dd>{money(value)}</dd>
            {local(value) && <dd className="local">{local(value)}</dd>}
            {key !== 'total' && total > 0n && (
              <dd className="share">
                <span aria-hidden="true"><i style={{ width: `${share(value)}%` }} /></span>
                {percent(share(value))} of total
              </dd>
            )}
          </div>
        ))}
      </dl>
      <button type="button" className="add-here" disabled={busy} onClick={getMoney}>Add test money</button>
      {local(1n) !== null && <p className="credit">Local amounts are estimates. <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates by Exchange Rate API</a></p>}
    </section>
  )
}
